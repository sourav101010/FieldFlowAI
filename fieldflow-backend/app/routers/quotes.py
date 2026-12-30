from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import notify
from ..database import get_db
from ..deps import require_roles
from ..models import Job, Quote, QuoteItem, QuoteStatus, NotificationKind, Role, User
from ..schemas import QuoteCreateIn, QuoteItemsIn, QuoteOut
from ..timeutil import utcnow
from .jobs import ensure_not_cancelled, get_visible_job

router = APIRouter(tags=["quotes"])
VIEWERS = (Role.owner, Role.customer, Role.admin, Role.technician)


def quote_maker(user: User = Depends(require_roles(Role.owner, Role.technician))) -> User:
    """Company quotes are the owner's work. An independent technician is their own owner."""
    if user.role == Role.technician and not user.is_solo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role cannot do this")
    return user


def visible_job_with_quotes(job_id: int, user: User, db: Session, *, lock: bool = False) -> Job:
    job = get_visible_job(job_id, user, db, lock=lock)
    if user.role == Role.technician and (not user.is_solo or job.business_id != user.business_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role cannot do this")
    return job


def _items(rows):
    return [QuoteItem(description=i.description, quantity=i.quantity, unit_price_bdt=i.unit_price_bdt)
            for i in rows]


def _get_quote(quote_id: int, user: User, db: Session) -> Quote:
    quote = db.get(Quote, quote_id)
    if not quote:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quote not found")
    visible_job_with_quotes(quote.job_id, user, db)  # same visibility rules as the job
    if user.role == Role.customer and quote.status == QuoteStatus.draft:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quote not found")  # customers never see drafts
    return quote


@router.post("/jobs/{job_id}/quotes", response_model=QuoteOut, status_code=201)
def create_quote(job_id: int, data: QuoteCreateIn, user: User = Depends(quote_maker),
                 db: Session = Depends(get_db)):
    job = visible_job_with_quotes(job_id, user, db, lock=True)
    ensure_not_cancelled(job)
    quote = Quote(job_id=job.id, language=data.language, items=_items(data.items))
    db.add(quote)
    db.commit()
    db.refresh(quote)
    return quote


@router.get("/jobs/{job_id}/quotes", response_model=list[QuoteOut])
def list_quotes(job_id: int, user: User = Depends(require_roles(*VIEWERS)), db: Session = Depends(get_db)):
    job = visible_job_with_quotes(job_id, user, db)
    q = select(Quote).where(Quote.job_id == job.id)
    if user.role == Role.customer:
        q = q.where(Quote.status != QuoteStatus.draft)
    return db.scalars(q.order_by(Quote.id)).all()


@router.get("/quotes/{quote_id}", response_model=QuoteOut)
def get_quote(quote_id: int, user: User = Depends(require_roles(*VIEWERS)), db: Session = Depends(get_db)):
    return _get_quote(quote_id, user, db)


@router.put("/quotes/{quote_id}/items", response_model=QuoteOut)
def replace_items(quote_id: int, data: QuoteItemsIn, user: User = Depends(quote_maker),
                  db: Session = Depends(get_db)):
    quote = _get_quote(quote_id, user, db)
    if quote.status != QuoteStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only draft quotes can be edited")
    quote.items = _items(data.items)
    db.commit()
    db.refresh(quote)
    return quote


@router.post("/quotes/{quote_id}/send", response_model=QuoteOut)
def send_quote(quote_id: int, user: User = Depends(quote_maker), db: Session = Depends(get_db)):
    quote = _get_quote(quote_id, user, db)
    if quote.status != QuoteStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only draft quotes can be sent")
    job = get_visible_job(quote.job_id, user, db, lock=True)
    ensure_not_cancelled(job)
    if job.customer_id is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Link a customer account to the job before sending a quote")
    quote.status = QuoteStatus.sent
    notify.send(db, [job.customer_id], NotificationKind.quote_sent, job)
    db.commit()
    db.refresh(quote)
    return quote


def _decide(quote_id: int, new_status: QuoteStatus, user: User, db: Session) -> Quote:
    quote = _get_quote(quote_id, user, db)
    if quote.status != QuoteStatus.sent:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only a sent quote can be approved or rejected")
    job = get_visible_job(quote.job_id, user, db, lock=True)
    ensure_not_cancelled(job)
    quote.status = new_status
    kind = NotificationKind.quote_approved if new_status == QuoteStatus.approved else NotificationKind.quote_rejected
    notify.send(db, notify.providers(job, db), kind, job)
    quote.decided_at = utcnow()
    db.commit()
    db.refresh(quote)
    return quote


@router.post("/quotes/{quote_id}/approve", response_model=QuoteOut)
def approve_quote(quote_id: int, user: User = Depends(require_roles(Role.customer)), db: Session = Depends(get_db)):
    return _decide(quote_id, QuoteStatus.approved, user, db)


@router.post("/quotes/{quote_id}/reject", response_model=QuoteOut)
def reject_quote(quote_id: int, user: User = Depends(require_roles(Role.customer)), db: Session = Depends(get_db)):
    return _decide(quote_id, QuoteStatus.rejected, user, db)

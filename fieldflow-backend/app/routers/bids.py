"""Open jobs and bids.

Independent technicians and the technicians of a Team bid straight to the customer. In a Business a technician
prepares a bid and the owner approves it, and the business has at most one official bid (status pending) on a job.
An owner can also bid directly and name the technician. The customer gives the date and
time of the work with the job, so everyone sees it before bidding, and accepts one bid.
"""
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from .. import locations, notify, plans
from ..database import get_db
from ..deps import business_of, require_roles
from ..models import Bid, BidStatus, Job, JobIgnore, JobStatus, NotificationKind, Role, User
from ..schemas import AcceptBidIn, BidIn, BidOut, BidWithJobOut, JobOut, OfferOut, OpenJobOut, SeenBidIn
from ..timeutil import utcnow
from .jobs import get_visible_job
from .technicians import track_records

router = APIRouter(tags=["open jobs and bids"])
provider = require_roles(Role.technician, Role.owner)
technician_only = require_roles(Role.technician)
owner_only = require_roles(Role.owner)

WAITING = (BidStatus.pending, BidStatus.awaiting_approval)
SENT = (BidStatus.pending, BidStatus.accepted, BidStatus.rejected)  # the customer has seen these


def is_open_to(user: User, job: Job) -> bool:
    """A customer's unassigned request: for one business if they named it, otherwise for everyone."""
    return (job.status == JobStatus.new and job.technician_id is None and job.customer_id is not None
            and job.business_id in (None, user.business_id))


def get_open_job(job_id: int, user: User, db: Session, *, lock: bool = False) -> Job:
    job = db.get(Job, job_id, with_for_update=lock or None)
    if not job or not is_open_to(user, job):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This job is not open for bids")
    return job


def _bid_by(technician_id: int, job: Job) -> Bid | None:
    return next((b for b in job.bids if b.technician_id == technician_id), None)


def _bids_freely(user: User) -> bool:
    """No owner's approval needed."""
    return user.role == Role.technician and (user.is_solo or user.is_team)


def _as_seen_by(user: User, job: Job, ignored: bool) -> OpenJobOut:
    company = [b for b in job.bids if b.business_id == user.business_id]
    if user.role == Role.technician:
        company = [b for b in company if b.technician_id != user.id and b.status in SENT]
    return OpenJobOut(
        id=job.id, title=job.title, description=job.description, address=job.address, location=job.location, category=job.category,
        budget_bdt=job.budget_bdt, scheduled_at=job.scheduled_at, created_at=job.created_at, photos=job.photos, bid_count=job.bid_count,
        ignored=ignored, my_bid=_bid_by(user.id, job), team_bids=company)


@router.get("/open-jobs", response_model=list[OpenJobOut])
def list_open_jobs(ignored: bool = False, location: str | None = None, limit: int = Query(default=50, ge=1, le=200),
                   offset: int = Query(default=0, ge=0),
                   user: User = Depends(provider), db: Session = Depends(get_db)):
    """Open jobs this account can bid on. ignored=true lists the ones this person chose to hide.

    location keeps the jobs in or around one place, and those posted without a place.
    """
    hidden = exists().where(JobIgnore.job_id == Job.id, JobIgnore.technician_id == user.id)
    q = select(Job).where(
        Job.status == JobStatus.new, Job.technician_id.is_(None), Job.customer_id.is_not(None),
        or_(Job.business_id.is_(None), Job.business_id == user.business_id),
        hidden if ignored else ~hidden)
    if location:
        if location not in locations.PLACES:
            raise HTTPException(422, "Choose a location from the list")
        q = q.where(or_(Job.location_id.is_(None), Job.location_id.in_(locations.nearby(location))))
    jobs = db.scalars(q.order_by(Job.id.desc()).limit(limit).offset(offset)).all()
    return [_as_seen_by(user, job, ignored) for job in jobs]


@router.get("/open-jobs/{job_id}", response_model=OpenJobOut)
def open_job(job_id: int, user: User = Depends(provider), db: Session = Depends(get_db)):
    job = get_open_job(job_id, user, db)
    return _as_seen_by(user, job, db.get(JobIgnore, (job.id, user.id)) is not None)


@router.put("/open-jobs/{job_id}/ignore", status_code=204)
def ignore_job(job_id: int, user: User = Depends(provider), db: Session = Depends(get_db)):
    job = get_open_job(job_id, user, db, lock=True)
    bid = _bid_by(user.id, job)
    if bid and bid.status in WAITING:
        raise HTTPException(status.HTTP_409_CONFLICT, "Withdraw your bid before ignoring this job")
    db.merge(JobIgnore(job_id=job.id, technician_id=user.id))
    db.commit()
    return Response(status_code=204)


@router.delete("/open-jobs/{job_id}/ignore", status_code=204)
def stop_ignoring(job_id: int, user: User = Depends(provider), db: Session = Depends(get_db)):
    row = db.get(JobIgnore, (job_id, user.id))
    if row:
        db.delete(row)
        db.commit()
    return Response(status_code=204)


def _make_official(bid: Bid, job: Job, user: User, db: Session) -> None:
    """Show the bid to the customer. In a Business any other waiting bid steps back; a Team's bids stand side by side."""
    business = business_of(user, db)
    plans.ensure_can_bid(business)
    plans.ensure_job_slot(db, business, job.id)
    for other in job.bids:
        if other is not bid and other.business_id == business.id and other.status in WAITING and not business.is_team:
            other.status = BidStatus.not_approved
            notify.send(db, [other.technician_id], NotificationKind.bid_not_approved, job, actor=user)
    bid.status = BidStatus.pending
    bid.submitted_at = utcnow()
    notify.send(db, [job.customer_id], NotificationKind.bid_received, job, name=bid.technician.full_name)


@router.put("/open-jobs/{job_id}/bid", response_model=BidOut)
def place_bid(job_id: int, data: BidIn, user: User = Depends(provider), db: Session = Depends(get_db)):
    """Place a bid, or change the one already placed. After a customer declines, a new offer can be made."""
    job = get_open_job(job_id, user, db, lock=True)  # the customer can't accept a bid while it is changing
    business = business_of(user, db)
    plans.ensure_can_bid(business)
    technician = user
    if user.role == Role.owner:
        technician = db.get(User, data.technician_id) if data.technician_id else None
        if (not technician or not technician.does_jobs or technician.business_id != business.id
                or not technician.is_active):
            raise HTTPException(422, "technician_id must be an active technician in your business")
    needs_approval = user.role == Role.technician and not _bids_freely(user)

    bid = _bid_by(technician.id, job)
    if bid is None:
        bid = Bid(job_id=job.id, technician_id=technician.id, technician=technician)
        job.bids.append(bid)
    elif needs_approval and bid.is_live:
        raise HTTPException(status.HTTP_409_CONFLICT, "The owner has sent this bid. Ask them to change it.")
    bid.business_id = business.id
    bid.price_bdt = data.price_bdt
    bid.message = (data.message or "").strip() or None
    if needs_approval:
        bid.status = BidStatus.awaiting_approval
        notify.send(db, notify.owners(business.id, db), NotificationKind.bid_needs_approval, job, name=user.full_name)
    else:
        _make_official(bid, job, user, db)
        if user.role == Role.owner:
            notify.send(db, [technician.id], NotificationKind.bid_sent_for_you, job, actor=user)
        elif business.is_team:
            notify.send(db, notify.owners(business.id, db), NotificationKind.team_bid, job, name=user.full_name)
    hidden = db.get(JobIgnore, (job.id, user.id))
    if hidden:
        db.delete(hidden)
    db.commit()
    db.refresh(bid)
    return bid


@router.delete("/open-jobs/{job_id}/bid", status_code=204)
def withdraw_bid(job_id: int, user: User = Depends(technician_only), db: Session = Depends(get_db)):
    job = get_open_job(job_id, user, db, lock=True)
    bid = _bid_by(user.id, job)
    if not bid:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bid not found")
    if bid.status == BidStatus.pending and not _bids_freely(user):
        raise HTTPException(status.HTTP_409_CONFLICT, "The owner has sent this bid. Ask them to change it.")
    db.delete(bid)
    db.commit()
    return Response(status_code=204)


@router.get("/bids", response_model=list[BidWithJobOut])
def list_bids(team: bool = False, waiting: bool = False, limit: int = Query(default=50, ge=1, le=200),
              offset: int = Query(default=0, ge=0), user: User = Depends(provider), db: Session = Depends(get_db)):
    """A technician's own bids (team=true: the company's official bids), or every bid of an owner's company.

    waiting=true keeps only the ones that need the owner's approval.
    """
    q = select(Bid)
    if user.role == Role.owner:
        q = q.where(Bid.business_id == user.business_id)
    elif team:
        q = q.where(Bid.business_id == user.business_id, Bid.status.in_(SENT))
    else:
        q = q.where(Bid.technician_id == user.id)
    if waiting:
        q = q.where(Bid.status == BidStatus.awaiting_approval)
    return db.scalars(q.order_by(Bid.id.desc()).limit(limit).offset(offset)).all()


# ---------- the owner's decision ----------
def _check_unchanged(bid: Bid, seen: SeenBidIn) -> None:
    if seen.price_bdt not in (None, bid.price_bdt):
        raise HTTPException(status.HTTP_409_CONFLICT, "The technician has just changed this bid")


def _company_bid(bid_id: int, user: User, db: Session) -> tuple[Bid, Job]:
    found = db.get(Bid, bid_id)
    if not found or found.business_id != user.business_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bid not found")
    job = db.get(Job, found.job_id, with_for_update=True)
    db.expire_all()  # read again now that nobody else can change it
    bid = next((b for b in job.bids if b.id == bid_id), None)
    if not bid or not is_open_to(user, job):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This job is not open for bids")
    return bid, job


@router.post("/bids/{bid_id}/approve", response_model=BidOut)
def approve_bid(bid_id: int, data: SeenBidIn, user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """The company's bid goes to the customer."""
    bid, job = _company_bid(bid_id, user, db)
    if bid.status != BidStatus.awaiting_approval or not bid.technician.is_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "This bid is not waiting for approval")
    _check_unchanged(bid, data)
    _make_official(bid, job, user, db)
    notify.send(db, [bid.technician_id], NotificationKind.bid_approved, job)
    db.commit()
    db.refresh(bid)
    return bid


@router.post("/bids/{bid_id}/reject", response_model=BidOut)
def reject_bid(bid_id: int, user: User = Depends(owner_only), db: Session = Depends(get_db)):
    """Keep a prepared bid from the customer, or take back an official one."""
    bid, job = _company_bid(bid_id, user, db)
    if bid.status not in WAITING:
        raise HTTPException(status.HTTP_409_CONFLICT, "This bid is not waiting for approval")
    bid.status = BidStatus.not_approved
    notify.send(db, [bid.technician_id], NotificationKind.bid_not_approved, job, actor=user)
    db.commit()
    db.refresh(bid)
    return bid


# ---------- the customer's decision ----------
@router.get("/jobs/{job_id}/bids", response_model=list[OfferOut])
def bids_on_job(job_id: int, user: User = Depends(require_roles(Role.customer, Role.owner, Role.admin)),
                db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db)
    if user.role == Role.owner:  # never show a rival business's prices
        bids = [b for b in job.bids if b.business_id == user.business_id]
    else:
        bids = [b for b in job.bids if b.status in SENT and (b.is_live or b.status != BidStatus.pending)]
    records = track_records({b.technician_id for b in bids}, db)
    return [OfferOut(**BidOut.model_validate(b).model_dump(), **records[b.technician_id]) for b in bids]


def _live_bid(job: Job, bid_id: int) -> Bid:
    if job.status != JobStatus.new or job.technician_id is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This job already has a technician")
    bid = next((b for b in job.bids if b.id == bid_id), None)
    if not bid or not bid.is_live:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This bid is no longer available")
    return bid


@router.post("/jobs/{job_id}/bids/{bid_id}/decline", response_model=BidOut)
def decline_bid(job_id: int, bid_id: int, user: User = Depends(require_roles(Role.customer)),
                db: Session = Depends(get_db)):
    """Say no to one bid. The job stays open and the technician can offer something else."""
    job = get_visible_job(job_id, user, db, lock=True)
    bid = _live_bid(job, bid_id)
    bid.status = BidStatus.rejected
    notify.send(db, {bid.technician_id} | notify.owners(bid.business_id, db), NotificationKind.bid_declined, job,
                actor=user, name=bid.technician_name)
    db.commit()
    db.refresh(bid)
    return bid


@router.post("/jobs/{job_id}/bids/{bid_id}/accept", response_model=JobOut)
def accept_bid(job_id: int, bid_id: int, data: AcceptBidIn, user: User = Depends(require_roles(Role.customer)),
               db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db, lock=True)
    bid = _live_bid(job, bid_id)
    _check_unchanged(bid, data)
    if job.needs_visit_time:
        raise HTTPException(status.HTTP_409_CONFLICT, "Choose a new date and time first")
    winners = {bid.technician_id} | notify.owners(bid.business_id, db)
    notify.send(db, winners, NotificationKind.bid_accepted, job, actor=user, name=bid.technician_name)
    notify.close_bids(db, job, NotificationKind.job_taken, user, already_told=winners, keep=bid)
    bid.status = BidStatus.accepted
    job.business_id = bid.business_id
    job.technician_id = bid.technician_id
    job.status = JobStatus.assigned
    job.agreed_price_bdt = bid.price_bdt
    job.customer_note = (data.note or "").strip() or None
    db.commit()
    db.refresh(job)
    return job

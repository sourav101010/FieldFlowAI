"""Paying for a plan or a finished job: online through SSLCommerz, or in cash for a job.

Online money goes to the platform's one SSLCommerz store. What came in for jobs is recorded as owed to the
business or independent technician; paying it out happens outside this app.
"""
import secrets

from fastapi import APIRouter, Depends, Form, HTTPException, Query, Request, Response, status
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import func, select, true
from sqlalchemy.orm import Session

from .. import notify, plans, practice_payment, sslcommerz
from ..config import settings
from ..database import get_db
from ..deps import business_of, current_user, require_roles
from ..models import (Business, Job, JobStatus, NotificationKind, Payment, PaymentMethod, PaymentStatus, Plan, PlanRequest,
                      RequestStatus, Role, User)
from ..schemas import CashIn, OwedOut, PayIn, PaymentConfigOut, PaymentOut, PaymentStartOut, PlanPayIn
from ..timeutil import utcnow
from .jobs import get_visible_job

router = APIRouter(prefix="/payments", tags=["payments"])
provider = require_roles(Role.owner, Role.technician)
admin_only = require_roles(Role.admin)


def _pays_for_plan(user: User, db: Session) -> Business:
    business = business_of(user, db)
    if user.role == Role.technician and not business.is_solo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your business owner manages the plan")
    return business


# ---------- starting an online payment ----------
def _start(payment: Payment, user: User, data: PayIn, product: str, address: str, request: Request, db: Session) -> PaymentStartOut:
    practice = settings.practice_payment
    if not settings.online_payment and not practice:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Online payment is not set up")
    if not sslcommerz.MIN_BDT <= payment.amount_bdt <= sslcommerz.MAX_BDT:
        raise HTTPException(status.HTTP_409_CONFLICT, "Online payment works from 10 to 500,000 taka")
    if data.phone and data.phone.strip():
        user.phone = data.phone.strip()
    if not user.phone:
        raise HTTPException(422, "A phone number is needed to pay online")
    if practice:
        payment.tran_id = practice_payment.PREFIX + secrets.token_hex(10)
        payment.channel = f"TEST {practice_payment.WAYS.get(data.way, 'online')}"
        db.add(payment)
        db.commit()
        # The app gets the address it reached us on, so the page opens on a phone over Wi-Fi. The website goes through a
        # proxy, so for it that would be the website's own address.
        base, end = (str(request.base_url), "?app=1") if data.app else (settings.api_url, "")
        return PaymentStartOut(id=payment.id, url=f"{base.rstrip('/')}/payments/practice/{payment.tran_id}{end}")
    db.add(payment)
    db.commit()  # saved first, so money that arrives always has a row to match
    try:
        url = sslcommerz.start(tran_id=payment.tran_id, amount_bdt=payment.amount_bdt, product=product,
                               name=user.full_name, email=user.email, phone=user.phone, address=address, way=data.way)
    except sslcommerz.GatewayError as e:
        payment.status, payment.problem = PaymentStatus.failed, str(e)[:200]
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "The payment page could not be opened. Try again later.")
    return PaymentStartOut(id=payment.id, url=url)


def _new(user: User, **fields) -> Payment:
    return Payment(tran_id="FF" + secrets.token_hex(12), payer_id=user.id, method=PaymentMethod.online,
                   status=PaymentStatus.started, **fields)


@router.get("/config", response_model=PaymentConfigOut)
def payment_config(_: User = Depends(current_user)):
    return PaymentConfigOut(online=settings.online_payment or settings.practice_payment, sandbox="sandbox" in settings.sslcommerz_url,
                            practice=settings.practice_payment)


@router.post("/plan", response_model=PaymentStartOut, status_code=201)
def pay_for_plan(data: PlanPayIn, request: Request, user: User = Depends(provider), db: Session = Depends(get_db)):
    business = _pays_for_plan(user, db)
    plans.ensure_can_choose(db, business, data.plan)
    payment = _new(user, business_id=business.id, plan=data.plan, 
                   amount_bdt=plans.with_vat(plans.PLAN_LIMITS[data.plan].price_bdt))
    return _start(payment, user, data, f"FieldFlow {data.plan.value} plan, 30 days", "Bangladesh", request, db)


@router.post("/jobs/{job_id}", response_model=PaymentStartOut, status_code=201)
def pay_for_job(job_id: int, data: PayIn, request: Request, user: User = Depends(require_roles(Role.customer)),
                db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db)
    _ensure_payable(job)
    if job.open_payment and job.open_payment.status == PaymentStatus.review:
        raise HTTPException(status.HTTP_409_CONFLICT, "Your payment is being checked")
    if job.reported_cash:
        raise HTTPException(status.HTTP_409_CONFLICT, "You said you paid in cash. Take that back before paying online.")
    if job.amount_due_bdt is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This job has no agreed price yet")
    payment = _new(user, business_id=job.business_id, job_id=job.id, amount_bdt=job.amount_due_bdt)
    return _start(payment, user, data, f"FieldFlow job {job.id}", job.address or (job.location["en"] if job.location else "Bangladesh"), request, db)


def _ensure_payable(job: Job) -> None:
    if job.status != JobStatus.completed:
        raise HTTPException(status.HTTP_409_CONFLICT, "A job can be paid once it is completed")
    if job.payment:
        raise HTTPException(status.HTTP_409_CONFLICT, "This job is already paid")


# ---------- cash ----------
@router.post("/jobs/{job_id}/cash", response_model=PaymentOut, status_code=201)
def record_cash(job_id: int, data: CashIn, user: User = Depends(provider), db: Session = Depends(get_db)):
    """The technician or the owner confirms that the customer paid in cash."""
    job = get_visible_job(job_id, user, db, lock=True)
    _ensure_payable(job)
    payment = job.reported_cash
    if payment is None:
        payment = _new_cash(job, data, user)
        db.add(payment)
    elif data.amount_bdt is not None and abs(data.amount_bdt - payment.amount_bdt) >= 0.01:
        # The customer has just changed what they reported, so this isn't the amount on the screen.
        raise HTTPException(status.HTTP_409_CONFLICT, "The customer reported a different amount")
    payment.status, payment.paid_at = PaymentStatus.paid, utcnow()
    notify.send(db, [job.customer_id], NotificationKind.payment_confirmed, job, actor=user)
    db.commit()
    db.refresh(payment)
    return payment


def _new_cash(job: Job, data: CashIn, user: User) -> Payment:
    amount = job.amount_due_bdt if job.amount_due_bdt is not None else data.amount_bdt
    if amount is None:
        raise HTTPException(422, "Enter the amount")
    payment = _new(user, business_id=job.business_id, job_id=job.id, amount_bdt=amount)
    payment.method = PaymentMethod.cash
    return payment


@router.post("/jobs/{job_id}/cash-paid", response_model=PaymentOut, status_code=201)
def report_cash(job_id: int, data: CashIn, user: User = Depends(require_roles(Role.customer)),
                db: Session = Depends(get_db)):
    """The customer says they paid in cash. The job counts as paid once the technician or owner confirms it."""
    job = get_visible_job(job_id, user, db, lock=True)
    _ensure_payable(job)
    if job.open_payment and job.open_payment.status == PaymentStatus.review:
        raise HTTPException(status.HTTP_409_CONFLICT, "Your payment is being checked")
    if job.reported_cash:
        return job.reported_cash
    payment = _new_cash(job, data, user)
    payment.status = PaymentStatus.reported
    db.add(payment)
    notify.send(db, notify.providers(job, db), NotificationKind.cash_reported, job, actor=user)
    db.commit()
    db.refresh(payment)
    return payment


@router.delete("/jobs/{job_id}/cash-paid", status_code=204)
def undo_reported_cash(job_id: int, user: User = Depends(require_roles(Role.customer, Role.owner, Role.technician)),
                       db: Session = Depends(get_db)):
    """The customer takes it back, or the technician or owner says the cash was not received."""
    job = get_visible_job(job_id, user, db, lock=True)
    payment = job.reported_cash
    if not payment:
        raise HTTPException(status.HTTP_409_CONFLICT, "There is no cash payment to confirm")
    payment.status = PaymentStatus.failed
    payment.problem = "withdrawn" if user.role == Role.customer else "not_received"
    if user.role != Role.customer:
        notify.send(db, [job.customer_id], NotificationKind.cash_not_received, job, actor=user)
    db.commit()
    return Response(status_code=204)


# ---------- finding out what happened ----------
def _complete(payment: Payment, db: Session) -> None:
    """The money has arrived: turn the plan on, or mark the job paid."""
    if payment.job_id is not None:
        job = db.get(Job, payment.job_id, with_for_update=True, populate_existing=True)
        if job.payment and job.payment.id != payment.id:
            payment.status, payment.problem = PaymentStatus.review, "already_paid"
            return
        if job.reported_cash:  # an online payment started earlier has arrived after all
            job.reported_cash.problem, job.reported_cash.status = "paid_online", PaymentStatus.failed
        notify.send(db, notify.providers(job, db), NotificationKind.job_paid, job)
        notify.send(db, [job.customer_id], NotificationKind.payment_confirmed, job)
    else:
        plans.activate(db.get(Business, payment.business_id, with_for_update=True, populate_existing=True), payment.plan)
        for row in db.scalars(select(PlanRequest).where(
                PlanRequest.business_id == payment.business_id, PlanRequest.plan == payment.plan,
                PlanRequest.status == RequestStatus.pending)):
            row.status, row.decided_at = RequestStatus.approved, utcnow()  # paid, so no admin is needed
        notify.send(db, notify.account_holders(payment.business, db), NotificationKind.plan_activated, None,
                    title=payment.plan.value)
    payment.status, payment.problem = PaymentStatus.paid, None


def _settle(payment_id: int, db: Session) -> Payment:
    """Ask SSLCommerz about a payment and act on the answer, once."""
    payment = db.get(Payment, payment_id)
    if payment.method == PaymentMethod.cash or payment.status in (PaymentStatus.paid, PaymentStatus.review):
        return payment
    if payment.tran_id.startswith(practice_payment.PREFIX):  # SSLCommerz knows nothing about it
        return payment
    result = sslcommerz.check(payment.tran_id)
    payment = db.get(Payment, payment_id, with_for_update=True, populate_existing=True)
    if payment.status in (PaymentStatus.paid, PaymentStatus.review):
        return payment  # the browser and the notification can arrive together
    if result.status == "paid":
        payment.val_id, payment.channel, payment.paid_at = result.val_id, result.channel, utcnow()
        if abs(result.amount_bdt - payment.amount_bdt) >= 0.01:
            payment.status, payment.problem = PaymentStatus.review, "wrong_amount"
        elif result.risky:  # SSLCommerz says to hold the service until the payer is verified
            payment.status, payment.problem = PaymentStatus.review, "high_risk"
        else:
            db.flush()  # _complete reads the job and its payments again, which would undo unsaved changes
            _complete(payment, db)
    else:
        payment.status = PaymentStatus.failed if result.status == "failed" else PaymentStatus.started
    db.commit()
    db.refresh(payment)
    return payment


def _settle_by_tran_id(tran_id: str, db: Session) -> Payment:
    payment = db.scalar(select(Payment).where(Payment.tran_id == tran_id))
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    try:
        return _settle(payment.id, db)
    except sslcommerz.GatewayError:
        return payment  # the website offers "check again"


@router.api_route("/return/{tran_id}", methods=["GET", "POST"], include_in_schema=False)
def back_from_gateway(tran_id: str, db: Session = Depends(get_db)):
    """SSLCommerz sends the payer's browser here. Its form data is ignored; the answer comes from SSLCommerz itself."""
    payment = _settle_by_tran_id(tran_id, db)
    return RedirectResponse(f"{settings.web_url.rstrip('/')}/payments/{payment.id}", status.HTTP_303_SEE_OTHER)


@router.post("/ipn/{tran_id}", include_in_schema=False)
def notification(tran_id: str, db: Session = Depends(get_db)):
    """Server-to-server notice. It can only reach a backend that is on the internet, not one on localhost."""
    _settle_by_tran_id(tran_id, db)
    return Response(status_code=200)


# ---------- practising without a store ----------
def _practice(tran_id: str, db: Session, lock: bool = False) -> Payment:
    payment = None
    if settings.practice_payment and tran_id.startswith(practice_payment.PREFIX):  # gone once there is a real store
        query = select(Payment).where(Payment.tran_id == tran_id)
        payment = db.scalar(query.with_for_update() if lock else query)
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    return payment


@router.get("/practice/{tran_id}", response_class=HTMLResponse, include_in_schema=False)
def practice_page(tran_id: str, app: bool = False, db: Session = Depends(get_db)):
    return practice_payment.page(_practice(tran_id, db), app)


@router.post("/practice/{tran_id}", include_in_schema=False)
def practice_pay(tran_id: str, result: str = Form(), app: bool = False, db: Session = Depends(get_db)):
    """The hard-to-guess number in the address is the proof, as on a gateway's page. No money moves."""
    payment = _practice(tran_id, db, lock=True)
    if payment.status == PaymentStatus.started:
        if result == "pay":
            payment.paid_at = utcnow()
            db.flush()
            _complete(payment, db)
        else:
            payment.status = PaymentStatus.failed
        db.commit()
    if app:  # the app is waiting under this page; the website may not be reachable from the phone
        return HTMLResponse(practice_payment.page(payment, app))
    return RedirectResponse(f"{settings.web_url.rstrip('/')}/payments/{payment.id}", status.HTTP_303_SEE_OTHER)


# ---------- reading ----------
def _visible(user: User):
    if user.role == Role.admin:
        return Payment.id.is_not(None)
    if user.role == Role.owner or user.is_solo:
        return Payment.business_id == user.business_id
    return Payment.payer_id == user.id


@router.get("", response_model=list[PaymentOut])
def list_payments(limit: int = Query(default=50, ge=1, le=200), offset: int = Query(default=0, ge=0),
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Admins see all; owners and independent technicians their account's; customers their own."""
    return db.scalars(select(Payment).where(_visible(user)).order_by(Payment.id.desc()).limit(limit).offset(offset)).all()


@router.get("/owed", response_model=list[OwedOut])
def owed(user: User = Depends(require_roles(Role.admin, Role.owner, Role.technician)), db: Session = Depends(get_db)):
    """Job money the platform received online for each business or independent technician. Payouts aren't recorded."""
    rows = db.execute(
        select(Business.id, Business.name, func.sum(Payment.amount_bdt)).join(Payment, Payment.business_id == Business.id)
        .where(_visible(user), Payment.job_id.is_not(None), Payment.method == PaymentMethod.online,
               Payment.status == PaymentStatus.paid,
               # practice money is not owed to anyone once a real store is in use
               true() if settings.practice_payment else Payment.tran_id.not_like(practice_payment.PREFIX + "%"))
        .group_by(Business.id, Business.name).order_by(Business.name))
    return [OwedOut(business_id=i, business_name=n, amount_bdt=a) for i, n, a in rows]


def _get(payment_id: int, user: User, db: Session) -> Payment:
    payment = db.scalar(select(Payment).where(Payment.id == payment_id, _visible(user)))
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    return payment


@router.get("/{payment_id}", response_model=PaymentOut)
def get_payment(payment_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _get(payment_id, user, db)


@router.post("/{payment_id}/check", response_model=PaymentOut)
def check_payment(payment_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Ask SSLCommerz again, for example when the browser was closed before it came back."""
    payment = _get(payment_id, user, db)
    if payment.method == PaymentMethod.online and not settings.online_payment and not settings.practice_payment:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Online payment is not set up")
    try:
        return _settle(payment.id, db)
    except sslcommerz.GatewayError:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "SSLCommerz did not answer. Try again in a moment.")


@router.post("/{payment_id}/accept", response_model=PaymentOut)
def accept_reviewed(payment_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    """After looking at a held payment in the SSLCommerz panel, the admin lets it count."""
    payment = db.get(Payment, payment_id, with_for_update=True)
    if not payment or payment.status != PaymentStatus.review:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This payment is not waiting for a check")
    _complete(payment, db)
    if payment.status != PaymentStatus.paid:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "This job is already paid")
    db.commit()
    db.refresh(payment)
    return payment

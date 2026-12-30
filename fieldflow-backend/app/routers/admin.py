import re

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import envfile, gemini, notify, plans, sslcommerz
from ..config import settings
from ..database import get_db
from ..deps import require_roles
from ..models import Business, NotificationKind, Plan, PlanRequest, RequestStatus, Role, User
from ..schemas import ActiveIn, AdminUserOut, BusinessOut, PlanIn, PlanRequestOut, ServicesIn, ServicesOut
from ..timeutil import utcnow

router = APIRouter(prefix="/admin", tags=["admin"])
admin_only = require_roles(Role.admin)


@router.get("/users", response_model=list[AdminUserOut])
def list_users(role: Role | None = None, limit: int = Query(default=100, ge=1, le=500),
               offset: int = Query(default=0, ge=0),
               _: User = Depends(admin_only), db: Session = Depends(get_db)):
    q = select(User)
    if role:
        q = q.where(User.role == role)
    return db.scalars(q.order_by(User.id).limit(limit).offset(offset)).all()


@router.patch("/users/{user_id}/active", response_model=AdminUserOut)
def set_user_active(user_id: int, data: ActiveIn, admin: User = Depends(admin_only),
                    db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if target.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot block your own account")
    target.is_active = data.is_active
    if target.is_active:
        target.sits_out_for_owner = False
    db.commit()
    db.refresh(target)
    return target


@router.get("/businesses", response_model=list[BusinessOut])
def list_businesses(_: User = Depends(admin_only), db: Session = Depends(get_db)):
    return db.scalars(select(Business).order_by(Business.id)).all()


@router.patch("/businesses/{business_id}/plan", response_model=BusinessOut)
def set_plan(business_id: int, data: PlanIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    biz = db.get(Business, business_id)
    if not biz:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Business not found")
    if data.plan != Plan.free and data.plan not in plans.plans_for(biz):
        raise HTTPException(422, "This plan is not for this kind of account")
    plans.activate(biz, data.plan)  # paid plans run for one period
    for row in db.scalars(select(PlanRequest).where(PlanRequest.business_id == biz.id, PlanRequest.plan == data.plan,
                                                    PlanRequest.status == RequestStatus.pending)):
        row.status, row.decided_at = RequestStatus.approved, utcnow()  # so it isn't approved twice
    notify.send(db, notify.account_holders(biz, db), NotificationKind.plan_activated, None, title=data.plan.value)
    db.commit()
    db.refresh(biz)
    return biz


@router.get("/plan-requests", response_model=list[PlanRequestOut])
def list_plan_requests(_: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Requests waiting for an answer, oldest first."""
    return db.scalars(select(PlanRequest).where(PlanRequest.status == RequestStatus.pending)
                      .order_by(PlanRequest.created_at)).all()


def _decide(request_id: int, new_status: RequestStatus, db: Session) -> PlanRequest:
    row = db.get(PlanRequest, request_id, with_for_update=True)
    if not row or row.status != RequestStatus.pending:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This request was already answered")
    if new_status == RequestStatus.approved:
        plans.activate(row.business, row.plan)
    kind = NotificationKind.plan_activated if new_status == RequestStatus.approved else NotificationKind.plan_declined
    notify.send(db, notify.account_holders(row.business, db), kind, None, title=row.plan.value)
    row.status, row.decided_at = new_status, utcnow()
    db.commit()
    db.refresh(row)
    return row


@router.post("/plan-requests/{request_id}/approve", response_model=PlanRequestOut)
def approve_plan_request(request_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return _decide(request_id, RequestStatus.approved, db)


@router.post("/plan-requests/{request_id}/decline", response_model=PlanRequestOut)
def decline_plan_request(request_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return _decide(request_id, RequestStatus.declined, db)


def _services(ai_problem: str | None = None, payment_problem: str | None = None) -> ServicesOut:
    payment = ("sandbox" if "sandbox" in settings.sslcommerz_url else "live") if settings.online_payment else \
        "practice" if settings.practice_payment else "off"
    return ServicesOut(google_client_id=settings.google_client_id.strip() or None, ai_on=gemini.is_on(), ai_problem=ai_problem,
                       payment=payment, store_id=settings.sslcommerz_store_id or None, payment_problem=payment_problem)


@router.get("/services", response_model=ServicesOut)
def services(_: User = Depends(admin_only)):
    """Are Google sign-in, the AI assistant and online payment on?"""
    return _services()


@router.put("/services", response_model=ServicesOut)
def set_services(data: ServicesIn, _: User = Depends(admin_only)):
    """Turns Google sign-in, the AI assistant and online payment on. Works at once and is kept in .env for the next start."""
    values, ai_problem, payment_problem = {}, None, None
    if data.google_client_id is not None:
        client_id = data.google_client_id.strip()
        if wrong := envfile.client_id_problem(client_id):
            raise HTTPException(422, wrong)
        values["GOOGLE_CLIENT_ID"] = client_id
    if data.gemini_api_key is not None:
        key = data.gemini_api_key.strip()
        if not re.fullmatch(r"[A-Za-z0-9_.\-]{20,300}", key):
            raise HTTPException(422, "That is not a Gemini API key. Copy it again from Google AI Studio.")
        try:
            ai_problem = gemini.try_key(key)
        except gemini.GeminiError as e:
            raise HTTPException(422, str(e))
        values["GEMINI_API_KEY"] = key
    if data.sslcommerz_store_id is not None or data.sslcommerz_store_password is not None:
        store, password = (data.sslcommerz_store_id or "").strip(), (data.sslcommerz_store_password or "").strip()
        if not all(re.fullmatch(r"[^\s#'\"\\\\$]{3,100}", v) for v in (store, password)):
            raise HTTPException(422, "Enter the store ID and the store password from SSLCommerz's email")
        url = sslcommerz.LIVE if data.sslcommerz_live else sslcommerz.SANDBOX
        try:
            if wrong := sslcommerz.try_store(store, password, url):
                raise HTTPException(422, wrong)
        except sslcommerz.GatewayError:
            payment_problem = "SSLCommerz did not answer. Try again in a moment."
        values |= {"SSLCOMMERZ_STORE_ID": store, "SSLCOMMERZ_STORE_PASSWORD": password, "SSLCOMMERZ_URL": url}
    envfile.save(values, envfile.ENV)
    for name, value in values.items():
        setattr(settings, name.lower(), value)
    return _services(ai_problem, payment_problem)

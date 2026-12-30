"""Subscription plans: what each one costs and allows, and whether an account may use it right now."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .config import settings
from .models import AiQuoteUse, Bid, Business, Invite, Job, Plan, Role, User
from .timeutil import as_utc, utcnow

PERIOD_DAYS = 30  # one paid month


@dataclass(frozen=True)
class PlanLimits:
    price_bdt: int
    technicians: int
    jobs_per_month: int  # "job opportunities": jobs received or created, plus other jobs officially bid on
    ai_quotes_per_month: int | None  # None: no limit
    dashboard: bool = False


# As on the "Subscription plans" slide. The free plan is a trial: its job and AI quotes count once, not every month.
# Prices are before VAT.
PLAN_LIMITS: dict[Plan, PlanLimits] = {
    Plan.free: PlanLimits(price_bdt=0, technicians=1, jobs_per_month=1, ai_quotes_per_month=3),
    Plan.solo: PlanLimits(price_bdt=500, technicians=1, jobs_per_month=40, ai_quotes_per_month=30),
    Plan.team: PlanLimits(price_bdt=2000, technicians=5, jobs_per_month=200, ai_quotes_per_month=None, dashboard=True),
    Plan.business: PlanLimits(price_bdt=3799, technicians=10, jobs_per_month=400, ai_quotes_per_month=None, dashboard=True),
}


def with_vat(price_bdt: float) -> float:
    """What is really paid for a plan."""
    return round(price_bdt * (1 + settings.vat_percent / 100), 2)


def plans_for(business: Business) -> tuple[Plan, ...]:
    """The paid plans this kind of account can ask for."""
    return (Plan.solo,) if business.is_solo else (Plan.team, Plan.business)


def ensure_can_choose(db: Session, business: Business, plan: Plan) -> None:
    if plan not in plans_for(business):
        raise HTTPException(422, "This plan is not for this kind of account")
    if technician_count(db, business.id) > PLAN_LIMITS[plan].technicians:
        raise HTTPException(status.HTTP_409_CONFLICT, "You have more technicians than this plan allows")


# ---------- is the subscription usable? ----------
def activate(business: Business, plan: Plan) -> None:
    """Start or renew a plan for one period. Renewing early keeps the days that are left."""
    now = utcnow()
    if plan == Plan.free:
        business.plan_expires_at = None
    else:
        left = as_utc(business.plan_expires_at) if business.plan_expires_at else now
        start = max(now, left) if business.plan == plan else now
        business.plan_expires_at = start + timedelta(days=PERIOD_DAYS)
    business.plan = plan
    if not business.is_solo and plan != Plan.free:
        business.is_team = plan == Plan.team


def ensure_not_expired(business: Business) -> None:
    """Expiry stops new bids, assignments and invitations; everything already there stays readable."""
    if business.plan_expired:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This plan has expired. Renew it to bid, assign or invite.")


def ensure_can_bid(business: Business) -> None:
    ensure_not_expired(business)
    if not business.can_bid:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "The free plan can look at jobs but not bid. Choose a paid plan.")


# ---------- limits ----------
owner_doing_jobs = (User.role == Role.owner) & User.works_as_technician.is_(True)


def technician_count(db: Session, business_id: int) -> int:
    """Places in use: active technicians, the owner while they do jobs too, and unexpired, unaccepted invitations
    (so invites can't overshoot the limit)."""
    active = db.scalar(select(func.count(User.id)).where(
        User.business_id == business_id, User.is_active.is_(True),
        (User.role == Role.technician) | owner_doing_jobs)) or 0
    pending = db.scalar(select(func.count(Invite.id)).where(
        Invite.business_id == business_id, Invite.accepted_at.is_(None), Invite.expires_at > utcnow())) or 0
    return active + pending


def _counted_since(business: Business) -> datetime:
    """Paid plans count from the start of the month, the free trial from the start of the account."""
    if business.plan == Plan.free:
        return datetime(2000, 1, 1, tzinfo=timezone.utc)
    return utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _used_job_ids(business: Business):
    """Jobs this account received, created or officially bid on in the period. Each job counts once."""
    start, business_id = _counted_since(business), business.id
    bid_on = select(Bid.job_id).where(Bid.business_id == business_id, Bid.submitted_at >= start)
    return select(Job.id).where(or_(
        Job.id.in_(bid_on),
        (Job.business_id == business_id) & (Job.created_at >= start) & ~Job.won_by_bid))


def jobs_this_month(db: Session, business: Business) -> int:
    return db.scalar(select(func.count()).select_from(_used_job_ids(business).subquery())) or 0


def ai_quotes_used(db: Session, business: Business) -> int:
    return db.scalar(select(func.count(AiQuoteUse.id)).where(
        AiQuoteUse.business_id == business.id, AiQuoteUse.created_at >= _counted_since(business))) or 0


def ensure_ai_quote(db: Session, business: Business) -> None:
    ensure_not_expired(business)
    limit = PLAN_LIMITS[business.plan].ai_quotes_per_month
    if limit is not None and ai_quotes_used(db, business) >= limit:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your plan has no AI quotes left. Choose a bigger plan for more.")


def ensure_technician_slot(db: Session, business: Business, *, counting_pending_invite: bool = False) -> None:
    """Raise 403 if adding one more technician would exceed the plan.

    When accepting an invite, the invite itself is already counted as pending,
    so pass counting_pending_invite=True to avoid counting it twice.
    """
    limit = PLAN_LIMITS[business.plan].technicians
    used = technician_count(db, business.id) - (1 if counting_pending_invite else 0)
    if used >= limit:
        if db.scalar(select(User.id).where(User.business_id == business.id, owner_doing_jobs).limit(1)):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "All technician places are taken, and the owner uses one of them.")
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"Your {business.plan.value} plan allows {limit} technician(s). Upgrade to add more.",
        )


def ensure_job_slot(db: Session, business: Business, job_id: int | None = None) -> None:
    """Pass job_id when bidding: a job that is already counted needs no new slot."""
    if job_id is not None and db.scalar(_used_job_ids(business).where(Job.id == job_id)):
        return
    limit = PLAN_LIMITS[business.plan].jobs_per_month
    if jobs_this_month(db, business) >= limit:
        if business.plan == Plan.free:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "The free trial includes one job. A paid plan is needed for more.")
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"This business reached its {limit} jobs/month limit on the {business.plan.value} plan.",
        )

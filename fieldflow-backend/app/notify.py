"""In-app notifications. They are saved together with the change they are about, so neither exists without the other.

Only the kind, a title (usually the job's) and a name are stored; the apps write the sentence in the reader's language.
"""
from collections.abc import Iterable

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .models import Bid, BidStatus, Business, Job, JobStatus, Notification, NotificationKind, Plan, Role, User
from .timeutil import utcnow

STATUS_KIND = {
    JobStatus.on_the_way: NotificationKind.on_the_way,
    JobStatus.in_progress: NotificationKind.in_progress,
    JobStatus.completed: NotificationKind.completed,
}


def owners(business_id: int | None, db: Session) -> set[int]:
    if business_id is None:
        return set()
    return set(db.scalars(select(User.id).where(User.business_id == business_id, User.role == Role.owner)))


def technicians(business_id: int, db: Session) -> set[int]:
    return set(db.scalars(select(User.id).where(User.business_id == business_id, User.role == Role.technician,
                                                User.is_active.is_(True))))


def can_bid_now(db: Session) -> set[int]:
    """Every active technician and owner whose plan lets them bid."""
    return set(db.scalars(select(User.id).join(Business, User.business_id == Business.id).where(
        User.is_active.is_(True), User.role.in_((Role.technician, Role.owner)), Business.plan != Plan.free,
        or_(Business.plan_expires_at.is_(None), Business.plan_expires_at > utcnow()))))


def account_holders(business: Business, db: Session) -> set[int]:
    """Who runs the account: a company's owner, or the independent technician."""
    if business.is_solo:
        return set(db.scalars(select(User.id).where(User.solo_business_id == business.id)))
    return owners(business.id, db)


def admins(db: Session) -> set[int]:
    return set(db.scalars(select(User.id).where(User.role == Role.admin, User.is_active.is_(True))))


def providers(job: Job, db: Session) -> set[int | None]:
    """The technician who has the job and, for a company, its owner."""
    return {job.technician_id} | owners(job.business_id, db)


def send(db: Session, to: Iterable[int | None], kind: NotificationKind, job: Job | None, *, actor: User | None = None,
         name: str | None = None, title: str = "") -> None:
    """Whoever caused the change (actor) isn't told about it."""
    for user_id in sorted({i for i in to if i is not None} - {actor.id if actor else None}):
        db.add(Notification(user_id=user_id, job_id=job.id if job else None, kind=kind,
                            job_title=job.title if job else title, name=name))


def close_bids(db: Session, job: Job, kind: NotificationKind, actor: User, *,
               already_told: Iterable[int | None] = (), keep: Bid | None = None) -> None:
    """The job is no longer open: close the bids still waiting and tell the people who made them, once each."""
    told: set[int] = set()
    for bid in job.bids:
        if bid is keep or bid.status not in (BidStatus.pending, BidStatus.awaiting_approval):
            continue
        told.add(bid.technician_id)
        if bid.status == BidStatus.pending:  # the owner hears about bids that had gone to the customer
            told |= owners(bid.business_id, db)
            bid.status = BidStatus.rejected
        else:
            bid.status = BidStatus.not_approved
    send(db, told - set(already_told), kind, job, actor=actor)

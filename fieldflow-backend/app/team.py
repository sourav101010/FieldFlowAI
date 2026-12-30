"""Technicians moving between their own account and a company."""
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Bid, BidStatus, Business, Job, JobStatus, User


def go_independent(technician: User, db: Session) -> None:
    """Put the technician on their own one-person account, creating it the first time."""
    if technician.solo_business_id is None:
        own = Business(name=technician.full_name, is_solo=True)
        db.add(own)
        db.flush()
        technician.solo_business_id = own.id
    technician.business_id = technician.solo_business_id


def close_waiting_bids(technician: User, db: Session) -> None:
    """Bids made for the account they are leaving no longer stand."""
    waiting = select(Bid).where(
        Bid.technician_id == technician.id, Bid.business_id == technician.business_id,
        Bid.status.in_((BidStatus.pending, BidStatus.awaiting_approval)))
    # Lock the jobs first, as accepting does, so a bid can't be accepted while it is being closed.
    job_ids = [b.job_id for b in db.scalars(waiting)]
    db.execute(select(Job.id).where(Job.id.in_(job_ids)).order_by(Job.id).with_for_update())
    for bid in db.scalars(waiting.execution_options(populate_existing=True)):
        bid.status = BidStatus.not_approved


def has_unfinished_jobs(person: User, db: Session) -> bool:
    return db.scalar(select(Job.id).where(
        Job.technician_id == person.id, Job.business_id == person.business_id,
        Job.status.not_in((JobStatus.completed, JobStatus.cancelled))).limit(1)) is not None


def leave(technician: User, db: Session) -> None:
    close_waiting_bids(technician, db)
    if has_unfinished_jobs(technician, db):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "This technician still has unfinished jobs. Finish or reassign them first.")
    go_independent(technician, db)

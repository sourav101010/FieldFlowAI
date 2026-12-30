from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .. import locations, notify, plans
from ..database import get_db
from ..deps import business_of, current_user, job_doer, require_roles
from ..models import (Bid, BidStatus, Business, CheckIn, Job, JobIgnore, JobPhoto, JobStatus, Notification, NotificationKind, Rating, Role,
                      User)
from ..schemas import AssignIn, CheckInIn, CheckInOut, JobCreateIn, JobOut, NoteIn, RatingIn, StatusIn, VisitIn
from ..timeutil import as_utc, utcnow

router = APIRouter(prefix="/jobs", tags=["jobs"])

# Allowed forward moves once a technician is assigned.
NEXT_STATUS = {
    JobStatus.assigned: JobStatus.on_the_way,
    JobStatus.on_the_way: JobStatus.in_progress,
    JobStatus.in_progress: JobStatus.completed,
}
CHECKIN_STATUSES = {JobStatus.assigned, JobStatus.on_the_way, JobStatus.in_progress}


def can_view(user: User, job: Job) -> bool:
    if user.role == Role.admin:
        return True
    if user.role == Role.owner:
        return job.business_id == user.business_id
    if user.role == Role.technician:
        return job.technician_id == user.id
    return job.customer_id == user.id  # customer


def can_take(user: User, job: Job) -> bool:
    """Company technicians may take their own company's unassigned jobs without bidding."""
    return (user.does_jobs and not user.is_solo and job.business_id is not None
            and job.business_id == user.business_id and job.status == JobStatus.new and job.technician_id is None)


def get_visible_job(job_id: int, user: User, db: Session, *, lock: bool = False) -> Job:
    """404 (not 403) when missing or not allowed, so job ids don't leak across businesses.

    lock=True holds the row until commit, so two people can't hand out the same job at once.
    """
    job = db.get(Job, job_id, with_for_update=lock or None)
    if not job or not can_view(user, job):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    return job


def ensure_not_cancelled(job: Job) -> None:
    if job.status == JobStatus.cancelled:
        raise HTTPException(status.HTTP_409_CONFLICT, "The customer cancelled this job")


@router.post("", response_model=JobOut, status_code=201)
def create_job(data: JobCreateIn, user: User = Depends(require_roles(Role.owner, Role.customer)),
               db: Session = Depends(get_db)):
    if data.location_id is not None and data.location_id not in locations.PLACES:
        raise HTTPException(422, "Choose a location from the list")
    customer_id = None
    if user.role == Role.owner:
        business_id = user.business_id
        if data.customer_email:
            customer = db.scalar(select(User).where(User.email == data.customer_email,
                                                    User.role == Role.customer))
            if not customer:
                raise HTTPException(422, "No customer account with that email")
            customer_id = customer.id
    else:
        if data.scheduled_at is None:
            raise HTTPException(422, "Choose the date and time of the work")
        if data.scheduled_at <= utcnow():
            raise HTTPException(422, "Choose a time in the future")
        business_id = data.business_id  # None: open to technicians of every business
        customer_id = user.id
    if business_id is not None or user.role == Role.owner:
        business = db.get(Business, business_id) if business_id else None
        if not business:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Business not found")
        plans.ensure_job_slot(db, business)
    job = Job(business_id=business_id, customer_id=customer_id, title=data.title,
              description=data.description, address=data.address, location_id=data.location_id, category=data.category.value,
              budget_bdt=data.budget_bdt,
              scheduled_at=data.scheduled_at if user.role == Role.customer else None)
    db.add(job)
    db.flush()
    if business_id is None:
        notify.send(db, notify.can_bid_now(db), NotificationKind.new_job, job)
    else:
        if user.role == Role.customer:
            notify.send(db, notify.account_holders(business, db), NotificationKind.job_requested, job, name=user.full_name)
        if not business.is_solo:
            notify.send(db, notify.technicians(business.id, db), NotificationKind.job_to_take, job)
    db.commit()
    db.refresh(job)
    return job


@router.get("", response_model=list[JobOut])
def list_jobs(status_: JobStatus | None = Query(default=None, alias="status"), mine: bool = False,
              limit: int = Query(default=50, ge=1, le=200), offset: int = Query(default=0, ge=0),
              user: User = Depends(current_user), db: Session = Depends(get_db)):
    """mine=true: only the jobs an owner does themselves."""
    q = select(Job)
    if mine and user.role == Role.owner:
        q = q.where(Job.technician_id == user.id, Job.business_id == user.business_id)
    elif user.role == Role.owner:
        q = q.where(Job.business_id == user.business_id)
    elif user.role == Role.technician:
        q = q.where(Job.technician_id == user.id)
    elif user.role == Role.customer:
        q = q.where(Job.customer_id == user.id)
    if status_:
        q = q.where(Job.status == status_)
    return db.scalars(q.order_by(Job.id.desc()).limit(limit).offset(offset)).all()


@router.get("/to-take", response_model=list[JobOut])
def jobs_to_take(user: User = Depends(job_doer), db: Session = Depends(get_db)):
    """The company's own jobs that no technician has yet: added by the owner, or sent to the company by a customer."""
    if user.is_solo:
        return []
    return db.scalars(select(Job).where(Job.business_id == user.business_id, Job.status == JobStatus.new,
                                        Job.technician_id.is_(None)).order_by(Job.id.desc()).limit(100)).all()


@router.post("/{job_id}/take", response_model=JobOut)
def take_job(job_id: int, user: User = Depends(job_doer), db: Session = Depends(get_db)):
    """A company technician takes one of the company's jobs without bidding. First come, first served."""
    job = db.get(Job, job_id, with_for_update=True)
    if not job or user.is_solo or job.business_id is None or job.business_id != user.business_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    if job.technician_id == user.id:
        return job
    ensure_not_cancelled(job)
    if not can_take(user, job):
        raise HTTPException(status.HTTP_409_CONFLICT, "This job already has a technician")
    plans.ensure_not_expired(business_of(user, db))
    job.technician_id = user.id
    job.status = JobStatus.assigned
    told = notify.owners(job.business_id, db)
    notify.send(db, told, NotificationKind.job_self_assigned, job, name=user.full_name)
    notify.send(db, [job.customer_id], NotificationKind.technician_assigned, job, name=user.full_name)
    notify.close_bids(db, job, NotificationKind.job_taken, user, already_told=told)
    db.commit()
    db.refresh(job)
    return job


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return get_visible_job(job_id, user, db)


@router.patch("/{job_id}/assign", response_model=JobOut)
def assign_job(job_id: int, data: AssignIn, user: User = Depends(require_roles(Role.owner)),
               db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db, lock=True)
    plans.ensure_not_expired(business_of(user, db))
    ensure_not_cancelled(job)
    if job.status not in (JobStatus.new, JobStatus.assigned):
        raise HTTPException(status.HTTP_409_CONFLICT, "Work has already started; cannot reassign")
    tech = db.get(User, data.technician_id)
    if (not tech or not tech.does_jobs or tech.business_id != job.business_id
            or not tech.is_active):
        raise HTTPException(422, "technician_id must be an active technician in your business")
    if job.technician_id != tech.id:
        notify.send(db, [job.technician_id], NotificationKind.job_reassigned, job, actor=user)
        notify.send(db, [tech.id], NotificationKind.job_assigned, job, actor=user)
        notify.send(db, [job.customer_id], NotificationKind.technician_assigned, job, actor=user, name=tech.full_name)
    job.technician_id = tech.id
    job.status = JobStatus.assigned
    # The owner has decided, so waiting bids are closed. The chosen technician already hears that they have the job.
    notify.close_bids(db, job, NotificationKind.job_taken, user, already_told=[tech.id])
    db.commit()
    db.refresh(job)
    return job


@router.patch("/{job_id}/status", response_model=JobOut)
def update_status(job_id: int, data: StatusIn,
                  user: User = Depends(require_roles(Role.owner, Role.technician)),
                  db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db, lock=True)  # the customer may be cancelling it right now
    ensure_not_cancelled(job)
    if job.status == JobStatus.new:
        raise HTTPException(status.HTTP_409_CONFLICT, "Assign a technician first")
    if NEXT_STATUS.get(job.status) != data.status:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Cannot move a job from {job.status.value} to {data.status.value}")
    job.status = data.status
    notify.send(db, notify.providers(job, db) | {job.customer_id}, notify.STATUS_KIND[data.status], job, actor=user,
                name=job.technician_name)
    db.commit()
    db.refresh(job)
    return job


@router.patch("/{job_id}/visit", response_model=JobOut)
def set_visit_time(job_id: int, data: VisitIn, user: User = Depends(require_roles(Role.customer)),
                   db: Session = Depends(get_db)):
    """Only the customer decides when the work is done, and can change it until they accept a bid. Bidders are told."""
    job = get_visible_job(job_id, user, db, lock=True)
    ensure_not_cancelled(job)
    if not job.can_set_visit_time:
        raise HTTPException(status.HTTP_409_CONFLICT, "The date and time can only be changed before you accept a bid")
    if data.scheduled_at <= utcnow():
        raise HTTPException(422, "Choose a time in the future")
    if job.scheduled_at is None or as_utc(job.scheduled_at) != data.scheduled_at:
        job.scheduled_at = data.scheduled_at
        told = notify.providers(job, db)
        for bid in job.bids:
            if bid.status in (BidStatus.pending, BidStatus.awaiting_approval):
                told |= {bid.technician_id} | notify.owners(bid.business_id, db)
        notify.send(db, told, NotificationKind.visit_set, job, actor=user,
                    name=data.scheduled_at.astimezone(timezone.utc).isoformat(timespec="minutes"))
    db.commit()
    db.refresh(job)
    return job


@router.patch("/{job_id}/note", response_model=JobOut)
def set_note(job_id: int, data: NoteIn, user: User = Depends(require_roles(Role.customer)),
             db: Session = Depends(get_db)):
    """The customer's note to the technician who has the job."""
    job = get_visible_job(job_id, user, db)
    if job.technician_id is None or job.status in (JobStatus.completed, JobStatus.cancelled):
        raise HTTPException(status.HTTP_409_CONFLICT, "Notes can only be changed while a technician has the job")
    job.customer_note = data.note.strip() or None
    db.commit()
    db.refresh(job)
    return job


# ---------- the customer changes their mind ----------
@router.post("/{job_id}/cancel", response_model=JobOut)
def cancel_job(job_id: int, user: User = Depends(require_roles(Role.customer)), db: Session = Depends(get_db)):
    """Call the job off before the work starts. It stays in everyone's list as cancelled."""
    job = get_visible_job(job_id, user, db, lock=True)
    if job.status == JobStatus.cancelled:
        return job
    if not job.can_cancel:
        raise HTTPException(status.HTTP_409_CONFLICT, "Work has already started, so this job can't be cancelled")
    _call_off(job, user, db)
    db.commit()
    db.refresh(job)
    return job


def _call_off(job: Job, customer: User, db: Session) -> None:
    told = notify.providers(job, db)
    notify.send(db, told, NotificationKind.job_cancelled, job, actor=customer)
    notify.close_bids(db, job, NotificationKind.job_cancelled, customer, already_told=told)
    job.status = JobStatus.cancelled


@router.delete("/{job_id}", status_code=204)
def delete_job(job_id: int, user: User = Depends(require_roles(Role.customer)), db: Session = Depends(get_db)):
    """Remove a request for good, with its photos and bids. Only while no business has ever had the job."""
    job = get_visible_job(job_id, user, db, lock=True)
    if not job.can_delete:
        raise HTTPException(status.HTTP_409_CONFLICT, "A business already has this job, so it can't be deleted")
    if job.status != JobStatus.cancelled:
        _call_off(job, user, db)
    db.flush()
    db.execute(update(Notification).where(Notification.job_id == job.id).values(job_id=None))  # people keep the message
    for part in (Bid, JobIgnore, JobPhoto):
        db.execute(delete(part).where(part.job_id == job.id))
    db.execute(delete(Job).where(Job.id == job.id))
    db.commit()
    return Response(status_code=204)


@router.put("/{job_id}/rating", response_model=JobOut)
def rate_technician(job_id: int, data: RatingIn, user: User = Depends(require_roles(Role.customer)),
                    db: Session = Depends(get_db)):
    """The customer rates the technician once the work is done. Sending it again changes the rating."""
    job = get_visible_job(job_id, user, db, lock=True)
    if job.status != JobStatus.completed or job.technician_id is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "You can rate the technician after the job is completed")
    comment = (data.comment or "").strip() or None
    if job.rating:
        job.rating.stars, job.rating.comment = data.stars, comment
    else:
        db.add(Rating(job_id=job.id, technician_id=job.technician_id, stars=data.stars, comment=comment))
        notify.send(db, notify.providers(job, db), NotificationKind.rated, job, name=str(data.stars))
    db.commit()
    db.refresh(job)
    return job


# ---------- FR10: GPS check-ins ----------
@router.post("/{job_id}/checkins", response_model=CheckInOut, status_code=201)
def check_in(job_id: int, data: CheckInIn, user: User = Depends(job_doer),
             db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db)
    if job.technician_id != user.id:  # an owner sees everyone's jobs, but checks in only at their own
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the technician on this job can check in")
    if job.status not in CHECKIN_STATUSES:
        raise HTTPException(status.HTTP_409_CONFLICT, "Check-in is only allowed on active jobs")
    row = CheckIn(job_id=job.id, technician_id=user.id, latitude=data.latitude, longitude=data.longitude)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.get("/{job_id}/checkins", response_model=list[CheckInOut])
def list_checkins(job_id: int, user: User = Depends(require_roles(Role.owner, Role.technician, Role.admin)),
                  db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db)
    return db.scalars(select(CheckIn).where(CheckIn.job_id == job.id).order_by(CheckIn.id)).all()

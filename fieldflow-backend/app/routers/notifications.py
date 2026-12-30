"""What happened to a person's jobs since they last looked."""
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user
from ..models import Job, Notification, User
from ..schemas import NotificationListOut, NotificationOut
from ..timeutil import utcnow
from .bids import is_open_to
from .jobs import can_view

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=NotificationListOut)
def list_notifications(limit: int = Query(default=20, ge=1, le=100), offset: int = Query(default=0, ge=0),
                       user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The person's own notifications, newest first, with the number they haven't read."""
    mine = Notification.user_id == user.id
    rows = db.scalars(select(Notification).where(mine).order_by(Notification.id.desc()).limit(limit).offset(offset)).all()
    unread = db.scalar(select(func.count(Notification.id)).where(mine, Notification.read_at.is_(None)))
    jobs = {j.id: j for j in db.scalars(select(Job).where(Job.id.in_({n.job_id for n in rows if n.job_id})))}
    items = []
    for n in rows:
        job = jobs.get(n.job_id)
        # Someone who bid on a job that went to another technician can no longer open it.
        can_open = job is not None and (can_view(user, job) or (user.business_id is not None and is_open_to(user, job)))
        items.append(NotificationOut(id=n.id, kind=n.kind, job_id=n.job_id if can_open else None, job_title=n.job_title,
                                     name=n.name, created_at=n.created_at, read=n.read_at is not None))
    return NotificationListOut(unread=unread, items=items)


@router.post("/read", status_code=204)
def mark_all_read(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
               .values(read_at=utcnow()))
    db.commit()
    return Response(status_code=204)


@router.post("/{notification_id}/read", status_code=204)
def mark_read(notification_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(Notification, notification_id)
    if not row or row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    row.read_at = row.read_at or utcnow()
    db.commit()
    return Response(status_code=204)

"""Photos of the problem, attached to a job."""
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user, require_roles
from ..images import image_response, read_image
from ..models import Job, JobPhoto, JobStatus, Role, User
from ..schemas import PhotoOut
from .bids import is_open_to
from .jobs import can_take, can_view, ensure_not_cancelled, get_visible_job

router = APIRouter(prefix="/jobs/{job_id}/photos", tags=["photos"])

MAX_PHOTOS = 5


@router.post("", response_model=PhotoOut, status_code=201)
def add_photo(job_id: int, file: UploadFile, user: User = Depends(require_roles(Role.customer, Role.owner)),
              db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db, lock=True)
    if job.status == JobStatus.completed:
        raise HTTPException(status.HTTP_409_CONFLICT, "This job is completed")
    ensure_not_cancelled(job)
    if len(job.photos) >= MAX_PHOTOS:
        raise HTTPException(status.HTTP_409_CONFLICT, f"A job can have at most {MAX_PHOTOS} photos")
    content_type, data = read_image(file)
    photo = JobPhoto(job_id=job.id, content_type=content_type, data=data)
    db.add(photo)
    db.commit()
    db.refresh(photo)
    return photo


def _get_photo(job: Job | None, photo_id: int, db: Session) -> JobPhoto:
    photo = db.get(JobPhoto, photo_id)
    if not job or not photo or photo.job_id != job.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return photo


@router.get("/{photo_id}", response_class=Response)
def get_photo(job_id: int, photo_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job and not can_view(user, job) and not can_take(user, job) \
            and not (user.role in (Role.technician, Role.owner) and is_open_to(user, job)):
        job = None
    photo = _get_photo(job, photo_id, db)
    return image_response(photo.content_type, photo.data)


@router.delete("/{photo_id}", status_code=204)
def delete_photo(job_id: int, photo_id: int, user: User = Depends(require_roles(Role.customer, Role.owner)),
                 db: Session = Depends(get_db)):
    job = get_visible_job(job_id, user, db)
    if job.status != JobStatus.new:
        raise HTTPException(status.HTTP_409_CONFLICT, "Photos can't be removed once a technician has the job")
    db.delete(_get_photo(job, photo_id, db))
    db.commit()
    return Response(status_code=204)

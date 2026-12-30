"""Technician profiles: written by the technician, read by customers, owners and admins."""
from datetime import date

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user, job_doer
from ..images import image_response, read_image
from ..models import Job, JobStatus, Rating, Role, TechnicianPhoto, TechnicianProfile, User
from ..schemas import MyProfileOut, ProfileIn, ProfileOut, ProfilePhotoOut
from ..timeutil import utcnow

router = APIRouter(prefix="/technicians", tags=["technician profiles"])

MAX_PHOTOS = 10
MAX_REVIEWS = 20
MIN_AGE, MAX_AGE = 16, 100


def age_on(born: date, today: date) -> int:
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def track_records(technician_ids: set[int], db: Session) -> dict[int, dict]:
    """Completed jobs and average rating for several technicians at once."""
    records = {i: {"completed_jobs": 0, "rating_average": None, "rating_count": 0} for i in technician_ids}
    done = select(Job.technician_id, func.count(Job.id)).where(
        Job.technician_id.in_(technician_ids), Job.status == JobStatus.completed).group_by(Job.technician_id)
    for technician_id, count in db.execute(done):
        records[technician_id]["completed_jobs"] = count
    rated = select(Rating.technician_id, func.avg(Rating.stars), func.count()).where(
        Rating.technician_id.in_(technician_ids)).group_by(Rating.technician_id)
    for technician_id, average, count in db.execute(rated):
        records[technician_id].update(rating_average=round(float(average), 1), rating_count=count)
    return records


def _details(technician: User, db: Session) -> dict:
    profile = db.get(TechnicianProfile, technician.id) or TechnicianProfile()
    photos = db.scalars(select(TechnicianPhoto).where(TechnicianPhoto.technician_id == technician.id)
                        .order_by(TechnicianPhoto.id)).all()
    reviews = db.execute(select(Rating.stars, Rating.comment, Rating.created_at, Job.category)
                         .join(Job, Rating.job_id == Job.id).where(Rating.technician_id == technician.id)
                         .order_by(Rating.created_at.desc()).limit(MAX_REVIEWS))
    return {
        "id": technician.id,
        "full_name": technician.full_name,
        "picture_id": technician.picture_id,
        "business_name": technician.business.name if technician.business and not technician.is_solo else None,
        "date_of_birth": profile.date_of_birth,
        "age": age_on(profile.date_of_birth, utcnow().date()) if profile.date_of_birth else None,
        "gender": profile.gender,
        "service_area": profile.service_area,
        "photos": [{"id": p.id, "caption": p.caption} for p in photos],
        "reviews": [dict(r) for r in reviews.mappings()],  # no customer names
        **track_records({technician.id}, db)[technician.id],
    }


def _has_profile(person: User, db: Session) -> bool:
    """An owner who has stopped working as a technician keeps the profile that their earlier customers can open."""
    return person.does_jobs or (person.role == Role.owner and db.scalar(
        select(Job.id).where(Job.technician_id == person.id).limit(1)) is not None)


def _visible_technician(technician_id: int, user: User, db: Session) -> User:
    technician = db.get(User, technician_id)
    if (not technician or not _has_profile(technician, db)
            or (user.role == Role.technician and user.id != technician.id)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Technician not found")
    return technician


@router.get("/me", response_model=MyProfileOut)
def my_profile(user: User = Depends(job_doer), db: Session = Depends(get_db)):
    return _details(user, db)


@router.put("/me", response_model=MyProfileOut)
def save_profile(data: ProfileIn, user: User = Depends(job_doer), db: Session = Depends(get_db)):
    if data.date_of_birth and not MIN_AGE <= age_on(data.date_of_birth, utcnow().date()) <= MAX_AGE:
        raise HTTPException(422, f"Age must be between {MIN_AGE} and {MAX_AGE}")
    user.full_name = data.full_name
    db.merge(TechnicianProfile(
        user_id=user.id, date_of_birth=data.date_of_birth, gender=data.gender.value if data.gender else None,
        service_area=(data.service_area or "").strip() or None))
    db.commit()
    db.refresh(user)
    return _details(user, db)


@router.post("/me/photos", response_model=ProfilePhotoOut, status_code=201)
def add_photo(file: UploadFile, caption: str = Form(default="", max_length=120),
              user: User = Depends(job_doer), db: Session = Depends(get_db)):
    count = db.scalar(select(func.count(TechnicianPhoto.id)).where(TechnicianPhoto.technician_id == user.id))
    if count >= MAX_PHOTOS:
        raise HTTPException(status.HTTP_409_CONFLICT, f"A profile can have at most {MAX_PHOTOS} photos")
    content_type, data = read_image(file)
    photo = TechnicianPhoto(technician_id=user.id, caption=caption.strip() or None,
                            content_type=content_type, data=data)
    db.add(photo)
    db.commit()
    db.refresh(photo)
    return photo


@router.delete("/me/photos/{photo_id}", status_code=204)
def delete_photo(photo_id: int, user: User = Depends(job_doer), db: Session = Depends(get_db)):
    photo = db.get(TechnicianPhoto, photo_id)
    if not photo or photo.technician_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    db.delete(photo)
    db.commit()
    return Response(status_code=204)


@router.get("/{technician_id}", response_model=ProfileOut)
def profile(technician_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _details(_visible_technician(technician_id, user, db), db)


@router.get("/{technician_id}/photos/{photo_id}", response_class=Response)
def get_photo(technician_id: int, photo_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    technician = _visible_technician(technician_id, user, db)
    photo = db.get(TechnicianPhoto, photo_id)
    if not photo or photo.technician_id != technician.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return image_response(photo.content_type, photo.data)

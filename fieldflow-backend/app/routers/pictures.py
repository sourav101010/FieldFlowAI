"""Profile pictures. Everyone can add one; it shows wherever their name does."""
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, status
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user
from ..images import image_response, read_image
from ..models import Job, Role, User, UserPicture
from ..schemas import UserOut

router = APIRouter(prefix="/pictures", tags=["profile pictures"])


def _remove(user: User, db: Session) -> None:
    old = db.scalar(select(UserPicture).where(UserPicture.user_id == user.id))
    if old:
        db.delete(old)
        db.flush()
    user.picture_id = None


@router.put("/me", response_model=UserOut)
def set_picture(file: UploadFile, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Add a picture, or put a new one in place of the old one."""
    content_type, data = read_image(file)
    db.refresh(user, with_for_update=True)  # two uploads at once: the last one wins
    _remove(user, db)
    picture = UserPicture(user_id=user.id, content_type=content_type, data=data)
    db.add(picture)
    db.flush()
    user.picture_id = picture.id
    db.commit()
    db.refresh(user)
    return user


@router.delete("/me", response_model=UserOut)
def remove_picture(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.refresh(user, with_for_update=True)
    _remove(user, db)
    db.commit()
    db.refresh(user)
    return user


def _may_see(viewer: User, person: User, db: Session) -> bool:
    """Technicians have a public profile. Customers and owners only show their face to the people they have a job with."""
    if viewer.id == person.id or viewer.role == Role.admin or person.does_jobs:
        return True
    if viewer.role != Role.customer and person.role != Role.customer:
        return viewer.business_id is not None and viewer.business_id == person.business_id
    customer, other = (viewer, person) if viewer.role == Role.customer else (person, viewer)
    if other.role == Role.technician:
        side = Job.technician_id == other.id
    elif other.role == Role.owner:
        side = Job.business_id == other.business_id
    else:
        return False
    return db.scalar(select(exists().where(Job.customer_id == customer.id, side)))


@router.get("/{picture_id}", response_class=Response)
def get_picture(picture_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    picture = db.get(UserPicture, picture_id)
    if not picture or not _may_see(user, db.get(User, picture.user_id), db):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return image_response(picture.content_type, picture.data)

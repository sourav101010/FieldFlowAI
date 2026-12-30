from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import Business, Role, User
from .security import decode_token

oauth2 = OAuth2PasswordBearer(tokenUrl="/auth/login")


def current_user(request: Request, token: str = Depends(oauth2), db: Session = Depends(get_db)) -> User:
    data = decode_token(token)
    if not data:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    try:
        user_id = int(data["sub"])
    except (KeyError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found or blocked")
    # Everyone needs a phone number. Accounts from before that rule, and new Google ones, add it first.
    if not user.phone and not request.url.path.startswith("/auth/"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Add your phone number first")
    return user


def require_roles(*roles: Role):
    """Role-based access (FR1, NFR2). Usage: Depends(require_roles(Role.owner))"""

    def checker(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role cannot do this")
        return user

    return checker


def job_doer(user: User = Depends(current_user)) -> User:
    """A technician, or an owner who also works as one."""
    if not user.does_jobs:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role cannot do this")
    return user


def business_of(user: User, db: Session) -> Business:
    """The business an owner/technician belongs to."""
    biz = db.get(Business, user.business_id) if user.business_id else None
    if not biz:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No business linked to this account")
    return biz

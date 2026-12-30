import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import google_auth, notify, plans, team
from ..config import settings
from ..database import get_db
from ..deps import current_user
from ..models import Business, Invite, NotificationKind, Role, User
from ..ratelimit import code_limiter, login_limiter
from ..schemas import (AcceptInviteIn, GoogleConfigOut, GoogleIn, InviteDetailsOut, InviteTokenIn, LanguageIn, PasswordIn,
                       PhoneIn, RegisterIn, TokenOut, UserOut)
from ..security import create_token, hash_invite_token, hash_password, verify_password
from ..timeutil import as_utc, utcnow

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserOut, status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    # Public sign-up: customers, owners and independent technicians.
    # Admins are created with the CLI; company technicians join through an owner's invitation.
    if data.role == Role.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin accounts cannot self-register")
    if db.scalar(select(User).where(User.email == data.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    business_id = None
    if data.role == Role.owner:
        if not data.business_name:
            raise HTTPException(422, "business_name is required for owners")
        biz = Business(name=data.business_name, is_team=data.is_team)
        db.add(biz)
        db.flush()
        business_id = biz.id
    user = User(email=data.email, full_name=data.full_name, phone=data.phone,
                password_hash=hash_password(data.password), role=data.role,
                business_id=business_id)
    db.add(user)
    if data.role == Role.technician:
        team.go_independent(user, db)
    db.commit()
    db.refresh(user)
    return user


def _open_invite(token: str, request: Request, db: Session) -> Invite:
    key = f"invite:{request.client.host if request.client else 'unknown'}"
    code_limiter.check(key)
    invite = db.scalar(select(Invite).where(Invite.token_hash == hash_invite_token(token)))
    if not invite or invite.accepted_at is not None or as_utc(invite.expires_at) < utcnow():
        code_limiter.fail(key)  # codes can't be guessed by trying many
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invitation is invalid or has expired")
    return invite


@router.post("/invite", response_model=InviteDetailsOut)
def invite_details(data: InviteTokenIn, request: Request, db: Session = Depends(get_db)):
    """For the page behind the link in the email: who is invited, and by which company."""
    invite = _open_invite(data.token, request, db)
    return InviteDetailsOut(
        email=invite.email, business_name=db.get(Business, invite.business_id).name, full_name=invite.full_name,
        phone=invite.phone, has_account=db.scalar(select(User.id).where(User.email == invite.email)) is not None)


@router.post("/accept-invite", response_model=UserOut, status_code=201)
def accept_invite(data: AcceptInviteIn, request: Request, db: Session = Depends(get_db)):
    """A technician opens the link or types the code from their owner, and chooses their own password."""
    invite = _open_invite(data.token, request, db)
    full_name, phone = data.full_name or invite.full_name, data.phone or invite.phone
    if not full_name or not phone:
        raise HTTPException(422, "A name and a phone number are needed")
    if db.scalar(select(User).where(User.email == invite.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    business = db.get(Business, invite.business_id)
    plans.ensure_not_expired(business)
    plans.ensure_technician_slot(db, business, counting_pending_invite=True)
    user = User(email=invite.email, full_name=full_name, phone=phone,
                password_hash=hash_password(data.password), role=Role.technician,
                business_id=invite.business_id)
    db.add(user)
    invite.accepted_at = utcnow()
    notify.send(db, notify.owners(business.id, db), NotificationKind.technician_joined, None, name=user.full_name,
                title=business.name)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenOut)
def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    key = f"{request.client.host if request.client else 'unknown'}:{form.username.lower()}"
    login_limiter.check(key)
    user = db.scalar(select(User).where(User.email == form.username))
    if not user or not verify_password(form.password, user.password_hash):
        login_limiter.fail(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")
    _ensure_active(user)
    login_limiter.clear(key)
    return TokenOut(access_token=create_token(user.id, user.role.value), user=user)


def _ensure_active(user: User) -> None:
    if user.sits_out_for_owner and not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your owner is using your place for now. Ask them to activate you again.")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is blocked")


@router.get("/google/config", response_model=GoogleConfigOut)
def google_config():
    """The website and the app ask here, so the client ID is typed in one place only. It is not a secret."""
    client_id = settings.google_client_id.strip() or None
    return GoogleConfigOut(client_id=client_id, setup=not client_id and settings.environment.lower() != "production")


@router.post("/google", response_model=TokenOut)
def google_login(data: GoogleIn, db: Session = Depends(get_db)):
    """Signs in by Google email; from the sign-up page it can also create the account."""
    claims = google_auth.verify(data.credential)
    email = claims["email"].lower()
    matches = db.scalars(select(User).where(func.lower(User.email) == email)).all()
    user = next((u for u in matches if u.email == email), matches[0] if matches else None)
    if not user:
        if data.role is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No account for this Google email")
        if not data.phone:
            raise HTTPException(422, "A phone number is needed")
        name = (claims.get("name") or "").strip()[:120]
        # A random password nobody knows: this account signs in with Google.
        user = register(RegisterIn(email=email, full_name=name if len(name) >= 2 else email[:120], phone=data.phone,
                                   password="g1-" + secrets.token_urlsafe(32), role=data.role,
                                   business_name=data.business_name, is_team=data.is_team), db)
    _ensure_active(user)
    return TokenOut(access_token=create_token(user.id, user.role.value), user=user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.patch("/me/language", response_model=UserOut)
def set_language(data: LanguageIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.language = data.language  # FR12: remembered after logout
    db.commit()
    db.refresh(user)
    return user


@router.patch("/me/phone", response_model=UserOut)
def set_phone(data: PhoneIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.phone = data.phone
    db.commit()
    db.refresh(user)
    return user


@router.patch("/me/password", status_code=204)
def change_password(data: PasswordIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """For anyone who wants a new password."""
    key = f"password:{user.id}"
    login_limiter.check(key)
    if not verify_password(data.current, user.password_hash):
        login_limiter.fail(key)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The current password is wrong")
    login_limiter.clear(key)
    user.password_hash = hash_password(data.new)
    db.commit()
    return Response(status_code=204)

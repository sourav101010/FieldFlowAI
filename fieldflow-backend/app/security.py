import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from jose import JWTError, jwt
from passlib.context import CryptContext

from .config import settings

pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
ALGO = "HS256"
INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"


def hash_password(p: str) -> str:
    return pwd.hash(p)


def verify_password(p: str, h: str) -> bool:
    return pwd.verify(p, h)


def create_token(user_id: int, role: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode({"sub": str(user_id), "role": role, "exp": exp}, settings.secret_key, ALGO)


def decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGO])
    except JWTError:
        return None


def new_invite_token() -> tuple[str, str]:
    """Returns (plain_token, sha256_hash). Only the hash is stored in the database."""
    # Ten characters without look-alikes (no 0/O, 1/I/L): short enough to read out, and it ends after a few days.
    code = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(10))
    plain = f"{code[:5]}-{code[5:]}"
    return plain, hash_invite_token(plain)


def hash_invite_token(plain: str) -> str:
    typed = "".join(plain.split())
    if len(typed) <= 12:  # typed by hand: capitals and the dash don't matter. Older invitations are longer.
        typed = typed.replace("-", "").upper()
    return hashlib.sha256(typed.encode()).hexdigest()

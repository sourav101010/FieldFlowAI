"""Create an admin account (admins cannot self-register).

Usage:  python -m app.scripts.create_admin admin@example.com "Full Name"
The password is read from the ADMIN_PASSWORD env var, or prompted if unset.
"""
import getpass
import os
import sys

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import SessionLocal
from ..models import Role, User
from ..security import hash_password


def create_admin(db: Session, email: str, full_name: str, password: str) -> User:
    try:  # same rules the API uses, otherwise the admin could never log in
        email = validate_email(email, check_deliverability=False).normalized
    except EmailNotValidError as e:
        raise ValueError(f"Invalid email: {e}")
    if len(password) < 8 or len(password.encode("utf-8")) > 72:
        raise ValueError("Password must be 8-72 characters")
    if db.scalar(select(User).where(User.email == email)):
        raise ValueError("Email already registered")
    user = User(email=email, full_name=full_name, password_hash=hash_password(password), role=Role.admin)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    email, name = sys.argv[1], sys.argv[2]
    password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Password: ")
    with SessionLocal() as db:
        try:
            user = create_admin(db, email, name, password)
        except ValueError as e:
            sys.exit(f"Error: {e}")
    print(f"Created admin {user.email} (id={user.id})")


if __name__ == "__main__":
    main()

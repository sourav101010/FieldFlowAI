"""Create demo accounts for every role. For local testing only.

4 admins, 4 customers and 4 solo technicians, who work under nobody. 4 Teams with 5 technicians under each owner, and
4 Businesses with 10 technicians under each owner. Accounts that can bid get a paid plan for 30 days.

Usage:  python -m app.scripts.create_demo_users
Safe to run again: accounts that already exist keep their jobs and bids. They get the password below, and a phone
number if they have none. Demo accounts from before 2026-12-30 are renamed, so that the numbers follow the owners.
"""
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import plans, team
from ..config import settings
from ..database import SessionLocal
from ..models import Business, Plan, Role, User
from ..security import hash_password, verify_password

PASSWORD = "fieldflow123"
RENAMED = {  # old email: new email
    "solo@example.com": "solotechnician@example.com",
    "solo2@example.com": "solotechnician2@example.com",
    "worker1@example.com": "businessworker1@example.com",
    "worker2@example.com": "businessworker2@example.com",
    "owner@example.com": "teamowner@example.com",
    "owner2@example.com": "teamowner2@example.com",
    "owner3@example.com": "teamowner3@example.com",
    "technician@example.com": "teamworker1@example.com",
    "technician2@example.com": "teamworker3@example.com",
    "technician3@example.com": "teamworker4@example.com",
    "technician4@example.com": "teamworker5@example.com",
}
OLD_NAMES = ({"Independent Technician", "Second Team Technician"}
             | {f"{n} {what}" for n in ("Demo", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh")
                for what in ("Admin", "Owner", "Technician", "Customer", "Worker", "Independent Technician", "Business Owner")})
TEAMS = ["Dhaka Repair Service", "Mirpur Fix House", "Uttara Home Care", "Mohammadpur Repair Team"]
BUSINESSES = ["Banani Service Company", "Gulshan Service Company", "Dhanmondi Service Company", "Bashundhara Service Company"]


def _email(name: str, n: int) -> str:
    """customer@, customer2@, customer3@ ..."""
    return f"{name}{n if n > 1 else ''}@example.com"


def _company(kind: str, n: int, name: str, size: int) -> list[tuple]:
    owner, first = _email("teamowner" if kind == "team" else "business", n), (n - 1) * size
    label = "Team" if kind == "team" else "Business"
    return [(Role.owner, owner, f"{label} Owner {n}", name),
            *((Role.technician, f"{kind}worker{first + i}@example.com", f"{label} {n} Technician {i}", owner) for i in range(1, size + 1))]


# role, email, full name, and for an owner the company's name, for its technicians the owner's email
DEMO_USERS: list[tuple[Role, str, str, str | None]] = [
    *((Role.admin, _email("admin", n), f"Admin {n}", None) for n in range(1, 5)),
    *((Role.customer, _email("customer", n), f"Customer {n}", None) for n in range(1, 5)),
    *((Role.technician, _email("solotechnician", n), f"Solo Technician {n}", None) for n in range(1, 5)),
    *(u for n, name in enumerate(TEAMS, 1) for u in _company("team", n, name, 5)),
    *(u for n, name in enumerate(BUSINESSES, 1) for u in _company("business", n, name, 10)),
]


def demo_phone(email: str) -> str:
    """No operator uses 012, so nobody real is called by accident."""
    return f"01200000{[e for _, e, *_ in DEMO_USERS].index(email) + 100}"


def _find(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email))


def _rename_older(db: Session) -> None:
    """People stay in their company with all their work; only the email changes, so that it fits the owner's."""
    for old, new in RENAMED.items():
        user = _find(db, old)
        if user and not _find(db, new):
            user.email = new
    db.flush()
    under = {email: owner for role, email, _, owner in DEMO_USERS if role == Role.technician and owner}
    owner_of = {}  # business: the demo owner's email
    for email in set(under.values()):
        owner = _find(db, email)
        if owner and owner.role == Role.owner:
            owner_of[owner.business_id] = email
    misplaced = [u for u in db.scalars(select(User).where(User.email.in_(under)).order_by(User.id))
                 if u.business_id in owner_of and owner_of[u.business_id] != under[u.email]]
    for user in misplaced:
        user.email = f"moving{user.id}@example.com"
    db.flush()
    for user in misplaced:
        user.email = next((e for e, o in under.items() if o == owner_of[user.business_id] and not _find(db, e)), user.email)
        db.flush()


def create_demo_users(db: Session) -> list[tuple[str, str, bool]]:
    """Returns (role, email, created) for each demo account."""
    _rename_older(db)
    results = []
    for role, email, name, company in DEMO_USERS:
        user = _find(db, email)
        created = user is None
        if user is None:
            business = None
            if role == Role.owner:
                business = Business(name=company)
                plans.activate(business, Plan.business if company in BUSINESSES else Plan.team)
                db.add(business)
                db.flush()
            elif company:
                business = _find(db, company).business
                if plans.technician_count(db, business.id) >= plans.PLAN_LIMITS[business.plan].technicians:
                    continue  # its places were filled by hand
            user = User(email=email, full_name=name, phone=demo_phone(email), password_hash=hash_password(PASSWORD), role=role,
                        business_id=business.id if business else None)
            db.add(user)
            db.flush()
            if role == Role.technician and not company:
                team.go_independent(user, db)
                plans.activate(db.get(Business, user.business_id), Plan.solo)
        elif user.role != role:
            raise ValueError(f"{email} already exists as {user.role.value}, not {role.value}")
        else:
            if not verify_password(PASSWORD, user.password_hash):
                user.password_hash = hash_password(PASSWORD)
            user.phone = user.phone or demo_phone(email)  # accounts from before phone numbers were required
            if user.full_name in OLD_NAMES:
                user.full_name = name
        results.append((user.role.value, email, created))
    db.commit()
    return results


def main() -> None:
    if settings.environment.lower() == "production":
        sys.exit("Error: demo accounts must not be created in production")
    with SessionLocal() as db:
        try:
            results = create_demo_users(db)
        except ValueError as e:
            sys.exit(f"Error: {e}")
    for role, email, created in results:
        print(f"{role:<11} {email:<29} password: {PASSWORD}   {'created' if created else 'ready'}")


if __name__ == "__main__":
    main()

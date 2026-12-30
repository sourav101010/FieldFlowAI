"""Shared fixtures. Tests use in-memory SQLite, so no Postgres is needed."""
import os
from datetime import timedelta

os.environ["DATABASE_URL"] = "sqlite://"  # set BEFORE the app is imported
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-long-enough-123456")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import models as _models  # noqa: E402,F401  (NOT "import app.models": that would shadow `app`)
from app.database import Base, get_db  # noqa: E402
from app.main import app as fastapi_app  # noqa: E402
from app.ratelimit import ai_limiter, code_limiter, map_limiter, login_limiter  # noqa: E402
from app.models import Business, Plan  # noqa: E402
from app.security import pwd  # noqa: E402
from app.timeutil import utcnow  # noqa: E402

pwd.update(bcrypt__rounds=4)  # fast hashing in tests only; production keeps the strong default

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestSession = sessionmaker(bind=engine, autoflush=False)


def _override_db():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    login_limiter.reset_all()
    ai_limiter.reset_all()
    map_limiter.reset_all()
    code_limiter.reset_all()
    fastapi_app.dependency_overrides[get_db] = _override_db
    yield
    fastapi_app.dependency_overrides.clear()


@pytest.fixture
def client():
    return TestClient(fastapi_app)


@pytest.fixture
def db():
    s = TestSession()
    yield s
    s.close()


PASSWORD = "password123"
PHONE = "01711111111"
TOMORROW = (utcnow() + timedelta(days=1)).isoformat()  # customers must say when they want the work done


class Helpers:
    """Small helpers so each test reads like a story."""

    def __init__(self, client, db):
        self.client, self.db = client, db

    def register(self, email, role="customer", **extra):
        body = {"email": email, "full_name": "Test User", "password": PASSWORD, "role": role, "phone": PHONE, **extra}
        return self.client.post("/auth/register", json=body)

    def login(self, email, password=PASSWORD):
        return self.client.post("/auth/login", data={"username": email, "password": password})

    def headers(self, email):
        r = self.login(email)
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    def owner(self, email="owner@test.com", business="Dhaka Plumbing", plan=None):
        r = self.register(email, "owner", business_name=business)
        assert r.status_code == 201
        if plan:
            self.set_plan(r.json()["business_id"], plan)
        return self.headers(email)

    def solo(self, email="solo@test.com", plan="solo"):
        """An independent technician."""
        r = self.register(email, "technician")
        assert r.status_code == 201, r.text
        if plan:
            self.set_plan(r.json()["business_id"], plan)
        return self.headers(email), r.json()["id"]

    def set_plan(self, business_id, plan, days=30, team=False):
        """Straight in the database; days=-1 makes a plan that has run out."""
        biz = self.db.get(Business, business_id)
        biz.plan, biz.plan_expires_at = Plan(plan), utcnow() + timedelta(days=days)
        biz.is_team = team
        self.db.commit()

    def customer(self, email="cust@test.com"):
        assert self.register(email, "customer").status_code == 201
        return self.headers(email)

    def technician(self, owner_headers, email="tech@test.com"):
        r = self.client.post("/businesses/me/invites", json={"email": email, "full_name": "Tech Person", "phone": PHONE}, headers=owner_headers)
        assert r.status_code == 201, r.text
        r = self.client.post("/auth/accept-invite", json={
            "token": r.json()["token"], "password": PASSWORD})
        assert r.status_code == 201, r.text
        return self.headers(email), r.json()["id"]

    def admin(self, email="admin@test.com"):
        from app.scripts.create_admin import create_admin
        create_admin(self.db, email, "Admin", PASSWORD).phone = PHONE
        self.db.commit()
        return self.headers(email)

    def job(self, owner_headers, **extra):
        body = {"title": "Fix leaking tap", "description": "Kitchen tap leaks", "address": "Mirpur 10", "scheduled_at": TOMORROW, **extra}
        r = self.client.post("/jobs", json=body, headers=owner_headers)
        assert r.status_code == 201, r.text
        return r.json()


@pytest.fixture
def h(client, db):
    return Helpers(client, db)

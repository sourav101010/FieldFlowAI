from datetime import timedelta

from app.models import Job, Plan
from app.plans import PLAN_LIMITS, with_vat
from app.timeutil import utcnow


def test_free_plan_allows_one_technician(h):
    o = h.owner()
    h.technician(o, "t1@test.com")
    r = h.client.post("/businesses/me/invites", json={"email": "t2@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o)
    assert r.status_code == 403 and "Upgrade" in r.json()["detail"]


def test_pending_invites_count_toward_the_limit(h):
    o = h.owner()
    assert h.client.post("/businesses/me/invites", json={"email": "t1@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).status_code == 201
    assert h.client.post("/businesses/me/invites", json={"email": "t2@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).status_code == 403


def test_upgrading_plan_unlocks_more_technicians(h):
    o = h.owner()
    h.technician(o, "t1@test.com")
    h.client.patch("/admin/businesses/1/plan", json={"plan": "team"}, headers=h.admin())
    assert h.client.post("/businesses/me/invites", json={"email": "t2@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).status_code == 201


def test_free_plan_is_a_trial_with_one_job(h):
    o = h.owner()
    limit = PLAN_LIMITS[Plan.free].jobs_per_month
    for i in range(limit):
        h.job(o, title=f"Job number {i}")
    r = h.client.post("/jobs", json={"title": "One too many", "description": "d"}, headers=o)
    assert r.status_code == 403 and "free trial" in r.json()["detail"]
    usage = h.client.get("/businesses/me", headers=o).json()
    assert usage["jobs_this_month"] == limit and usage["jobs_per_month_limit"] == limit == 1


def test_the_trial_job_does_not_come_back_next_month(h):
    o = h.owner()
    job = h.job(o)
    h.db.get(Job, job["id"]).created_at = utcnow() - timedelta(days=60)
    h.db.commit()
    assert h.client.post("/jobs", json={"title": "Next month", "description": "d"}, headers=o).status_code == 403
    h.set_plan(1, "team")
    assert h.client.post("/jobs", json={"title": "Next month", "description": "d"}, headers=o).status_code == 201


def test_prices_and_limits_of_each_plan():
    assert {p.value: (v.price_bdt, v.technicians, v.jobs_per_month) for p, v in PLAN_LIMITS.items()} == {
        "free": (0, 1, 1), "solo": (500, 1, 40), "team": (2000, 5, 200), "business": (3799, 10, 400)}
    assert [(v.ai_quotes_per_month, v.dashboard) for v in PLAN_LIMITS.values()] == [
        (3, False), (30, False), (None, True), (None, True)]
    assert with_vat(500) == 575 and with_vat(3799) == 4368.85


def test_usage_endpoint_for_owner(h):
    o = h.owner()
    h.technician(o)
    u = h.client.get("/businesses/me", headers=o).json()
    assert u["business"]["plan"] == "free" and u["technicians_used"] == 1 and u["technicians_limit"] == 1


# ---------- admin ----------
def test_admin_lists_users_and_filters_by_role(h):
    a = h.admin()
    h.owner()
    h.customer()
    assert len(h.client.get("/admin/users", headers=a).json()) == 3
    assert [u["role"] for u in h.client.get("/admin/users?role=customer", headers=a).json()] == ["customer"]


def test_admin_can_block_and_unblock(h):
    a = h.admin()
    c = h.customer()
    cid = h.client.get("/auth/me", headers=c).json()["id"]
    assert h.client.patch(f"/admin/users/{cid}/active", json={"is_active": False}, headers=a).json()["is_active"] is False
    assert h.client.get("/auth/me", headers=c).status_code == 401
    h.client.patch(f"/admin/users/{cid}/active", json={"is_active": True}, headers=a)
    assert h.login("cust@test.com").status_code == 200


def test_admin_cannot_block_self(h):
    a = h.admin()
    aid = h.client.get("/auth/me", headers=a).json()["id"]
    assert h.client.patch(f"/admin/users/{aid}/active", json={"is_active": False}, headers=a).status_code == 400


def test_admin_sees_all_jobs(h):
    a = h.admin()
    o1, o2 = h.owner("o1@test.com", "One"), h.owner("o2@test.com", "Two")
    h.job(o1)
    h.job(o2)
    assert len(h.client.get("/jobs", headers=a).json()) == 2


def test_create_admin_script_rules(db):
    import pytest
    from app.scripts.create_admin import create_admin
    create_admin(db, "root@test.com", "Root", "password123")
    with pytest.raises(ValueError):
        create_admin(db, "root@test.com", "Root", "password123")  # duplicate
    with pytest.raises(ValueError):
        create_admin(db, "r2@test.com", "Root", "short")


def test_create_admin_rejects_emails_the_api_would_reject(db):
    import pytest
    from app.scripts.create_admin import create_admin
    with pytest.raises(ValueError):
        create_admin(db, "admin@fieldflow.test", "Root", "password123")  # reserved .test domain
    with pytest.raises(ValueError):
        create_admin(db, "not-an-email", "Root", "password123")

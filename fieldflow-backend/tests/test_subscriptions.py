"""Plans, owner approval of bids, independent technicians, joining and leaving a company."""
import pytest

from app.models import User
from app.scripts.create_demo_users import create_demo_users
from tests.test_bids import Market


@pytest.fixture
def m(h):
    return Market(h)


def offers(m, who=None):
    return m.h.client.get(f"/jobs/{m.job}/bids", headers=who or m.customer).json()


def biz_id(m, who):
    return m.h.client.get("/businesses/me", headers=who).json()["business"]["id"]


# ---------- owner approval ----------
def test_customer_sees_a_company_bid_only_after_the_owner_approves(m):
    bid = m.prepare(m.tech_a, 700).json()
    assert bid["status"] == "awaiting_approval" and offers(m) == []
    assert m.h.client.get("/jobs", headers=m.customer).json()[0]["bid_count"] == 0
    assert m.accept(bid["id"]).status_code == 404
    assert [b["id"] for b in m.h.client.get("/bids?waiting=true", headers=m.owner_a).json()] == [bid["id"]]
    assert m.approve(bid["id"], m.owner_b).status_code == 404
    assert m.approve(bid["id"], m.tech_a).status_code == 403
    assert m.approve(bid["id"], m.owner_a, price_bdt=650).status_code == 409  # not the price on their screen
    assert m.approve(bid["id"], m.owner_a, price_bdt=700).json()["status"] == "pending"
    assert [b["price_bdt"] for b in offers(m)] == [700]
    assert m.prepare(m.tech_a, 100).status_code == 409  # already with the customer
    assert m.h.client.delete(f"/open-jobs/{m.job}/bid", headers=m.tech_a).status_code == 409
    listed = lambda who: m.h.client.get("/bids", headers=who).json()[0]  # noqa: E731
    assert listed(m.owner_a)["job_status"] is None
    assert m.accept(bid["id"]).status_code == 200
    # the owner follows the technician's job in the list of bids
    assert listed(m.owner_a)["job_status"] == "assigned"
    assert listed(m.owner_a)["visit_at"] and listed(m.tech_a)["visit_at"]


def test_losing_bid_does_not_show_how_the_job_goes(m):
    m.bid(m.tech_a), m.accept(m.bid(m.tech_b).json()["id"])
    lost = m.h.client.get("/bids", headers=m.owner_a).json()[0]
    assert lost["status"] == "rejected" and lost["job_status"] is None and lost["visit_at"] is None


def test_owner_rejects_a_bid_and_the_technician_can_prepare_another(m):
    bid = m.prepare(m.tech_a, 700).json()["id"]
    url = f"/bids/{bid}/reject"
    assert m.h.client.post(url, headers=m.owner_b).status_code == 404
    assert m.h.client.post(url, headers=m.owner_a).json()["status"] == "not_approved"
    assert m.h.client.post(url, headers=m.owner_a).status_code == 409 and offers(m) == []
    assert m.prepare(m.tech_a, 600).json()["status"] == "awaiting_approval"
    m.approve(bid, m.owner_a)
    assert m.h.client.post(url, headers=m.owner_a).status_code == 200  # taken back from the customer
    assert offers(m) == [] and m.accept(bid).status_code == 404


def test_a_company_has_one_official_bid_on_a_job(m):
    second, second_id = m.h.technician(m.owner_a, "ta2@test.com")
    first_bid = m.bid(m.tech_a, 700).json()["id"]
    second_bid = m.prepare(second, 650).json()["id"]
    colleagues = m.h.client.get(f"/open-jobs/{m.job}", headers=second).json()["team_bids"]
    assert [b["id"] for b in colleagues] == [first_bid]  # technicians see what the company submitted
    assert m.h.client.get(f"/open-jobs/{m.job}", headers=m.tech_b).json()["team_bids"] == []
    assert m.approve(second_bid, m.owner_a).status_code == 200
    assert [b["id"] for b in offers(m)] == [second_bid]
    assert [b["id"] for b in m.h.client.get("/bids?team=true", headers=m.tech_a).json()] == [second_bid]
    # The owner bids directly and picks who does the work; it goes straight to the customer.
    r = m.bid(m.owner_a, 500, technician_id=m.tech_a_id)
    assert r.json()["status"] == "pending" and r.json()["id"] == first_bid
    assert [(b["technician_id"], b["price_bdt"]) for b in offers(m)] == [(m.tech_a_id, 500)]
    assert m.bid(m.owner_a, 500).status_code == 422
    assert m.bid(m.owner_a, 500, technician_id=m.tech_b_id).status_code == 422
    assert m.accept(first_bid).json()["technician_id"] == m.tech_a_id


def test_waiting_bids_close_without_reaching_the_customer(m):
    waiting = m.prepare(m.tech_a).json()["id"]
    m.accept(m.bid(m.tech_b).json()["id"])
    assert m.h.client.get("/bids", headers=m.tech_a).json()[0]["status"] == "not_approved"
    assert m.approve(waiting, m.owner_a).status_code == 404
    assert len(offers(m)) == 1


# ---------- plans ----------
@pytest.mark.parametrize("plan,days", [("free", 30), ("team", -1)])
def test_no_bids_without_a_running_paid_plan(m, plan, days):
    waiting = m.prepare(m.tech_a).json()["id"]
    m.h.set_plan(biz_id(m, m.owner_a), plan, days)
    m.job = m.request()
    assert m.open_ids(m.tech_a)[0] == m.job  # looking is always allowed
    assert m.prepare(m.tech_a).status_code == 403
    assert m.bid(m.owner_a, technician_id=m.tech_a_id).status_code == 403
    assert m.approve(waiting, m.owner_a).status_code == 403


def test_budget_does_not_decide_who_needs_a_plan(m):
    free, _ = m.h.solo("free@test.com", plan=None)
    for budget in (100, 500, 5000):
        m.job = m.request(budget_bdt=budget)
        assert m.bid(free).status_code == 403


def test_expired_plan_keeps_history_and_running_work(m):
    done = m.job
    m.accept(m.bid(m.tech_a).json()["id"])
    m.job = m.request()
    offered = m.bid(m.tech_a).json()["id"]
    own = m.h.job(m.owner_a)["id"]
    m.h.set_plan(biz_id(m, m.owner_a), "team", -1)
    r = m.h.client.patch(f"/jobs/{own}/assign", json={"technician_id": m.tech_a_id}, headers=m.owner_a)
    assert r.status_code == 403 and "expired" in r.json()["detail"]
    assert m.h.client.post("/businesses/me/invites", json={"email": "n@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=m.owner_a).status_code == 403
    assert {j["id"] for j in m.h.client.get("/jobs", headers=m.owner_a).json()} == {own, done}
    assert m.h.client.get(f"/technicians/{m.tech_a_id}", headers=m.customer).status_code == 200
    r = m.h.client.patch(f"/jobs/{done}/status", json={"status": "on_the_way"}, headers=m.tech_a)
    assert r.status_code == 200 and m.accept(offered).status_code == 200


def test_free_owner_can_still_assign(h):
    owner = h.owner()
    _, tech = h.technician(owner)
    r = h.client.patch(f"/jobs/{h.job(owner)['id']}/assign", json={"technician_id": tech}, headers=owner)
    assert r.status_code == 200


def test_each_job_counts_once(m):
    used = lambda: m.h.client.get("/businesses/me", headers=m.owner_a).json()["jobs_this_month"]  # noqa: E731
    m.prepare(m.tech_a)
    assert used() == 0  # not sent yet
    bid = m.bid(m.owner_a, technician_id=m.tech_a_id).json()["id"]
    m.bid(m.owner_a, 450, technician_id=m.tech_a_id)
    assert used() == 1
    m.accept(bid)
    assert used() == 1


def test_plan_request_is_turned_on_by_the_admin(m):
    solo, _ = m.h.solo(plan=None)
    admin = m.h.admin()
    ask = lambda plan, who: m.h.client.post("/businesses/me/plan-request", json={"plan": plan}, headers=who)  # noqa: E731
    assert ask("team", solo).status_code == ask("solo", m.owner_a).status_code == ask("free", solo).status_code == 422
    assert ask("solo", m.tech_a).status_code == 403
    row = ask("solo", solo).json()
    assert row["price_bdt"] == 500 and ask("solo", solo).json()["id"] == row["id"]
    assert m.bid(solo).status_code == 403  # asking is not enough
    assert m.h.client.get("/admin/plan-requests", headers=m.owner_a).status_code == 403
    assert [r["id"] for r in m.h.client.get("/admin/plan-requests", headers=admin).json()] == [row["id"]]
    url = f"/admin/plan-requests/{row['id']}/approve"
    assert m.h.client.post(url, headers=admin).status_code == 200
    assert m.h.client.post(url, headers=admin).status_code == 404  # not twice
    me = m.h.client.get("/businesses/me", headers=solo).json()
    assert me["can_bid"] and me["business"]["plan_expires_at"] and me["pending_request"] is None
    assert m.bid(solo).json()["status"] == "pending"  # no approval step for an independent technician
    ask("business", m.owner_a)
    declined = m.h.client.get("/admin/plan-requests", headers=admin).json()[0]
    m.h.client.post(f"/admin/plan-requests/{declined['id']}/decline", headers=admin)
    assert m.h.client.get("/businesses/me", headers=m.owner_a).json()["business"]["plan"] == "team"


def test_cannot_ask_for_a_plan_with_too_few_seats(m):
    m.h.set_plan(biz_id(m, m.owner_a), "business")
    for i in range(5):
        m.h.technician(m.owner_a, f"extra{i}@test.com")
    r = m.h.client.post("/businesses/me/plan-request", json={"plan": "team"}, headers=m.owner_a)
    assert r.status_code == 409


# ---------- joining and leaving ----------
def test_independent_technician_joins_and_leaves_a_company(m):
    solo, solo_id = m.h.solo()
    own = biz_id(m, solo)
    m.bid(solo, 300)
    invite = m.h.client.post("/businesses/me/invites", json={"email": "solo@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=m.owner_a).json()
    join = lambda who: m.h.client.post("/businesses/me/join", json={"token": invite["token"]}, headers=who)  # noqa: E731
    assert join(m.h.solo("x@test.com")[0]).status_code == 400  # someone else's invitation
    joined = join(solo).json()
    assert joined["is_solo"] is False and joined["business_id"] == biz_id(m, m.owner_a)
    assert offers(m) == []  # the independent offer is closed
    assert m.h.client.post("/businesses/me/invites", json={"email": "solo@test.com", "full_name": "Tech", "phone": "01711111111"},
                           headers=m.owner_b).status_code == 409  # one company at a time

    m.accept(m.bid(m.owner_a, technician_id=solo_id).json()["id"])
    leave = lambda: m.h.client.post("/businesses/me/leave", headers=solo)  # noqa: E731
    assert leave().status_code == 409  # unfinished work
    for s in ("on_the_way", "in_progress", "completed"):
        m.h.client.patch(f"/jobs/{m.job}/status", json={"status": s}, headers=solo)
    left = leave().json()
    assert left["is_solo"] and left["business_id"] == own and leave().status_code == 409
    assert m.h.client.get("/businesses/me", headers=solo).json()["can_bid"]  # their own plan is still there
    assert [j["id"] for j in m.h.client.get("/jobs", headers=solo).json()] == [m.job]
    assert m.job in [j["id"] for j in m.h.client.get("/jobs", headers=m.owner_a).json()]
    profile = m.h.client.get(f"/technicians/{solo_id}", headers=m.customer).json()
    assert profile["completed_jobs"] == 1 and profile["business_name"] is None


def test_owner_removes_a_technician(m):
    waiting = m.prepare(m.tech_a).json()["id"]
    url = f"/businesses/me/technicians/{m.tech_a_id}"
    assert m.h.client.delete(url, headers=m.owner_b).status_code == 404
    assert m.h.client.delete(url, headers=m.owner_a).status_code == 204
    assert m.h.client.get("/businesses/me/technicians", headers=m.owner_a).json() == []
    assert m.approve(waiting, m.owner_a).status_code == 409
    me = m.h.client.get("/auth/me", headers=m.tech_a).json()
    assert me["is_solo"] and m.prepare(m.tech_a).status_code == 403  # their own account starts on the free plan


def test_invited_owner_or_customer_accounts_are_refused(m):
    for email in ("cust@test.com", "b@test.com"):
        assert m.h.client.post("/businesses/me/invites", json={"email": email, "full_name": "Tech", "phone": "01711111111"},
                               headers=m.owner_a).status_code == 409


def test_demo_accounts_can_bid(h):
    create_demo_users(h.db)
    assert not any(created for _, _, created in create_demo_users(h.db))
    solo = h.db.query(User).filter_by(email="solotechnician@example.com").one()
    assert solo.is_solo and solo.business.can_bid
    third = h.db.query(User).filter_by(email="teamowner3@example.com").one().business
    assert third.can_bid and {u.email.split("@")[0] for u in third.users} == {"teamowner3", *(f"teamworker{n}" for n in range(11, 16))}
    assert h.db.query(User).filter_by(email="teamowner@example.com").one().business.can_bid
    assert not h.db.query(User).filter_by(email="teamworker3@example.com").one().is_solo


def test_demo_companies_are_full_and_solo_technicians_are_under_nobody(h):
    create_demo_users(h.db)
    owners = h.db.query(User).filter(User.role == "owner").all()
    assert len(owners) == 8
    for o in owners:
        crew = [u for u in o.business.users if u.id != o.id]
        assert len(crew) == (5 if o.is_team else 10) and all(u.role.value == "technician" and not u.is_solo for u in crew)
    solos = h.db.query(User).filter(User.email.like("solotechnician%")).all()
    assert len(solos) == 4 and all(u.is_solo and len(u.business.users) == 1 for u in solos)
    assert h.db.query(User).filter(User.role == "customer").count() == h.db.query(User).filter(User.role == "admin").count() == 4


def test_old_demo_accounts_are_renamed_and_stay_in_their_company(h):
    from app.models import Role
    from app.security import hash_password, verify_password
    first, _ = h.owner("owner@example.com", "Dhaka Repair Service", plan="team"), h.owner("owner2@example.com", "Mirpur Fix House", plan="team")
    h.technician(first, "technician@example.com")
    find = lambda email: h.db.query(User).filter_by(email=email).one_or_none()
    second = find("owner2@example.com")
    moved = User(email="teamworker3@example.com", full_name="Second Technician", role=Role.technician, business_id=second.business_id,
                 password_hash=hash_password("other-pass"))
    h.db.add(moved)
    h.db.commit()
    ids = find("technician@example.com").id, moved.id
    create_demo_users(h.db)
    assert not any(created for _, _, created in create_demo_users(h.db))
    assert find("teamworker1@example.com").id == ids[0] and find("teamworker6@example.com").id == ids[1]  # 6 to 10 are teamowner2's
    assert find("teamworker6@example.com").business_id == find("teamowner2@example.com").business_id
    assert find("teamworker3@example.com").business_id == find("teamowner@example.com").business_id
    assert verify_password("fieldflow123", find("teamworker6@example.com").password_hash)

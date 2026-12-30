import pytest


from app.models import Bid, Job, JobPhoto, Notification
from conftest import TOMORROW

LATER = {"visit_set", "new_job", "job_to_take", "job_requested", "technician_joined", "bid_needs_approval", "bid_approved", "rated"}
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20


@pytest.fixture
def m(h):
    """A customer, a company (owner, technician) and an independent technician."""
    h.o = h.owner(plan="team")
    h.t, h.tid = h.technician(h.o)
    h.s, h.sid = h.solo()
    h.c = h.customer()
    return h


def post(m, path, who, **body):
    return m.client.post(path, json=body, headers=who)


def request_job(m, **extra):
    r = post(m, "/jobs", m.c, title="Fix tap", description="d", scheduled_at=TOMORROW, **extra)
    assert r.status_code == 201, r.text
    return r.json()


def bid(m, job, who, price=500, **extra):
    r = m.client.put(f"/open-jobs/{job['id']}/bid", headers=who, json={
        "price_bdt": price, **extra})
    assert r.status_code == 200, r.text
    return r.json()


def move(m, job, status, who):
    return m.client.patch(f"/jobs/{job['id']}/status", json={"status": status}, headers=who)


def inbox(m, who):
    return m.client.get("/notifications", headers=who).json()


def kinds(m, who):
    """Oldest first. The kinds in LATER have their own tests in test_accounts.py."""
    return [n["kind"] for n in reversed(inbox(m, who)["items"]) if n["kind"] not in LATER]


def won(m, who=None, tid=None):
    job = request_job(m)
    b = bid(m, job, who or m.s)
    assert post(m, f"/jobs/{job['id']}/bids/{b['id']}/accept", m.c).status_code == 200
    return job


def test_both_sides_follow_a_job(m):
    job = won(m)
    for s in ("on_the_way", "in_progress", "completed"):
        assert move(m, job, s, m.s).status_code == 200
    assert kinds(m, m.c) == ["bid_received", "on_the_way", "in_progress", "completed"]
    assert kinds(m, m.s) == ["bid_accepted"]  # not told about their own steps
    assert inbox(m, m.c)["items"][0]["name"] == "Test User"

    post(m, f"/payments/jobs/{job['id']}/cash-paid", m.c)
    m.client.delete(f"/payments/jobs/{job['id']}/cash-paid", headers=m.s)
    post(m, f"/payments/jobs/{job['id']}/cash-paid", m.c)
    post(m, f"/payments/jobs/{job['id']}/cash", m.s)
    assert kinds(m, m.s)[1:] == ["cash_reported", "cash_reported"]
    assert kinds(m, m.c)[4:] == ["cash_not_received", "payment_confirmed"]


def test_company_bids(m):
    job = request_job(m)
    b = bid(m, job, m.t)
    assert kinds(m, m.c) == []  # the customer can't see it yet
    assert post(m, f"/bids/{b['id']}/approve", m.o).status_code == 200
    sb = bid(m, job, m.s)
    assert kinds(m, m.c) == ["bid_received", "bid_received"]
    post(m, f"/jobs/{job['id']}/bids/{sb['id']}/decline", m.c)
    sb = bid(m, job, m.s, 400)
    post(m, f"/jobs/{job['id']}/bids/{b['id']}/accept", m.c)
    assert kinds(m, m.s) == ["bid_declined", "job_taken"]
    assert kinds(m, m.t) == ["bid_accepted"] and kinds(m, m.o) == ["bid_accepted"]
    assert inbox(m, m.s)["items"][0]["job_id"] is None  # no longer theirs to open
    assert inbox(m, m.t)["items"][0]["job_id"] == job["id"]
    move(m, job, "on_the_way", m.o)  # the owner did it, so the technician hears too
    assert kinds(m, m.t)[-1] == "on_the_way" and "on_the_way" not in kinds(m, m.o)


def test_owner_assigns_and_changes_technician(m):
    t2, tid2 = m.technician(m.o, "t2@test.com")
    job = m.job(m.o, customer_email="cust@test.com")
    url = f"/jobs/{job['id']}/assign"
    m.client.patch(url, json={"technician_id": m.tid}, headers=m.o)
    m.client.patch(url, json={"technician_id": m.tid}, headers=m.o)  # nothing new
    m.client.patch(url, json={"technician_id": tid2}, headers=m.o)
    assert kinds(m, m.t) == ["job_assigned", "job_reassigned"] and kinds(m, t2) == ["job_assigned"]
    assert kinds(m, m.c) == ["technician_assigned", "technician_assigned"] and kinds(m, m.o) == []


def test_reading(m):
    won(m)
    n = inbox(m, m.s)
    assert n["unread"] == 2 and n["items"][0]["read"] is False  # a new job, and the bid that won it
    nid = n["items"][0]["id"]
    assert post(m, f"/notifications/{nid}/read", m.c).status_code == 404  # someone else's
    assert post(m, f"/notifications/{nid}/read", m.s).status_code == 204
    assert inbox(m, m.s)["unread"] == 1 and inbox(m, m.s)["items"][0]["read"] is True
    assert inbox(m, m.c)["unread"] == 1
    assert post(m, "/notifications/read", m.c).status_code == 204
    assert inbox(m, m.c)["unread"] == 0
    assert m.client.get("/notifications").status_code == 401


def test_cancel_an_open_request(m):
    job = request_job(m)
    assert job["can_cancel"] and job["can_delete"]
    bid(m, job, m.t)
    bid(m, job, m.s)
    r = post(m, f"/jobs/{job['id']}/cancel", m.c)
    assert r.json()["status"] == "cancelled" and not r.json()["can_cancel"]
    assert m.client.get("/open-jobs", headers=m.s).json() == []
    assert m.client.get(f"/open-jobs/{job['id']}", headers=m.s).status_code == 404
    assert kinds(m, m.s) == ["job_cancelled"] and kinds(m, m.t) == ["job_cancelled"]
    assert [(b["status"], b["job_cancelled"]) for b in m.client.get("/bids", headers=m.s).json()] == [("rejected", True)]
    post(m, f"/jobs/{job['id']}/cancel", m.c)  # pressing twice changes nothing
    assert kinds(m, m.s) == ["job_cancelled"]
    assert m.client.get("/jobs?status=cancelled", headers=m.c).json()[0]["id"] == job["id"]


def test_cancel_after_accepting_keeps_the_record(m):
    job = won(m)
    move(m, job, "on_the_way", m.s)
    r = post(m, f"/jobs/{job['id']}/cancel", m.c)
    assert r.json()["status"] == "cancelled" and not r.json()["can_delete"]
    assert m.client.delete(f"/jobs/{job['id']}", headers=m.c).status_code == 409
    assert kinds(m, m.s)[-1] == "job_cancelled"
    assert m.client.get(f"/jobs/{job['id']}", headers=m.s).json()["status"] == "cancelled"
    # nothing goes on afterwards
    assert move(m, job, "in_progress", m.s).json()["detail"] == "The customer cancelled this job"
    assert post(m, f"/jobs/{job['id']}/checkins", m.s, latitude=1, longitude=1).status_code == 409
    assert m.client.patch(f"/jobs/{job['id']}/note", json={"note": "x"}, headers=m.c).status_code == 409
    assert m.client.post(f"/jobs/{job['id']}/photos", files={"file": ("a.png", PNG)}, headers=m.c).status_code == 409
    assert post(m, f"/payments/jobs/{job['id']}/cash-paid", m.c).status_code == 409


@pytest.mark.parametrize("steps", [["on_the_way", "in_progress"], ["on_the_way", "in_progress", "completed"]])
def test_too_late_to_cancel(m, steps):
    job = won(m)
    for s in steps:
        move(m, job, s, m.s)
    assert post(m, f"/jobs/{job['id']}/cancel", m.c).status_code == 409
    assert m.client.delete(f"/jobs/{job['id']}", headers=m.c).status_code == 409


def test_company_job_cancelled(m):
    job = m.job(m.o, customer_email="cust@test.com")
    m.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": m.tid}, headers=m.o)
    q = post(m, f"/jobs/{job['id']}/quotes", m.o, items=[{"description": "Tap", "unit_price_bdt": 100}]).json()
    post(m, f"/quotes/{q['id']}/send", m.o)
    assert post(m, f"/jobs/{job['id']}/cancel", m.c).status_code == 200
    assert kinds(m, m.o) == ["job_cancelled"] and kinds(m, m.t) == ["job_assigned", "job_cancelled"]
    assert post(m, f"/quotes/{q['id']}/approve", m.c).status_code == 409
    assert post(m, f"/jobs/{job['id']}/quotes", m.o, items=[{"description": "Tap", "unit_price_bdt": 1}]).status_code == 409
    assert m.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": m.tid}, headers=m.o).status_code == 409
    assert post(m, "/businesses/me/leave", m.t).status_code == 200  # a cancelled job isn't unfinished work


@pytest.mark.parametrize("cancel_first", [False, True])
def test_delete_a_request_with_everything_in_it(m, cancel_first):
    keep, job = request_job(m), request_job(m)
    bid(m, job, m.s)
    m.client.post(f"/jobs/{job['id']}/photos", files={"file": ("a.png", PNG)}, headers=m.c)
    m.client.put(f"/open-jobs/{job['id']}/ignore", headers=m.t)
    if cancel_first:
        post(m, f"/jobs/{job['id']}/cancel", m.c)
    assert m.client.delete(f"/jobs/{job['id']}", headers=m.c).status_code == 204
    assert m.client.get(f"/jobs/{job['id']}", headers=m.c).status_code == 404
    assert [j["id"] for j in m.client.get("/jobs", headers=m.c).json()] == [keep["id"]]
    assert kinds(m, m.s) == ["job_cancelled"] and inbox(m, m.s)["items"][0]["job_id"] is None
    assert m.db.query(Bid).count() == m.db.query(JobPhoto).count() == 0 and m.db.query(Job).count() == 1
    assert m.db.query(Notification).filter_by(job_id=job["id"]).count() == 0


def test_only_the_customer_of_the_job(m):
    job = request_job(m)
    other = m.customer("other@test.com")
    for who, code in ((other, 404), (m.s, 403), (m.o, 403)):
        assert post(m, f"/jobs/{job['id']}/cancel", who).status_code == code
        assert m.client.delete(f"/jobs/{job['id']}", headers=who).status_code == code

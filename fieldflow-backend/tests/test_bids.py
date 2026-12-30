"""Open jobs, photos and bidding."""
from datetime import datetime, timedelta, timezone

import pytest

from app.models import Job
from conftest import TOMORROW

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 50


def when(hours=24):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


class Market:
    """Two businesses with one technician each, and a customer with an open job."""

    def __init__(self, h):
        self.h = h
        self.owner_a, self.owner_b = (h.owner("a@test.com", "A Repairs", plan="team"),
                                      h.owner("b@test.com", "B Repairs", plan="team"))
        self.tech_a, self.tech_a_id = h.technician(self.owner_a, "ta@test.com")
        self.tech_b, self.tech_b_id = h.technician(self.owner_b, "tb@test.com")
        self.customer = h.customer()
        self.job = self.request()

    def request(self, **extra):
        body = {"title": "Gas smell", "description": "Near the stove", "category": "gas", "scheduled_at": TOMORROW, **extra}
        r = self.h.client.post("/jobs", json=body, headers=self.customer)
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def bid(self, tech, price=500, job=None, **extra):
        """A company technician's bid that the owner sends on to the customer (see test_subscriptions for each step)."""
        r = self.prepare(tech, price, job, **extra)
        if r.status_code != 200 or r.json()["status"] != "awaiting_approval":
            return r
        return self.approve(r.json()["id"], self.owner_a if tech is self.tech_a else self.owner_b)

    def approve(self, bid_id, owner, **seen):
        return self.h.client.post(f"/bids/{bid_id}/approve", json=seen, headers=owner)

    def prepare(self, tech, price=500, job=None, **extra):
        return self.h.client.put(f"/open-jobs/{job or self.job}/bid", headers=tech,
                                 json={"price_bdt": price, **extra})

    def accept(self, bid_id, who=None, **body):
        return self.h.client.post(f"/jobs/{self.job}/bids/{bid_id}/accept", json=body, headers=who or self.customer)

    def open_ids(self, tech, **params):
        return [j["id"] for j in self.h.client.get("/open-jobs", params=params, headers=tech).json()]

    def photo(self, data=PNG, who=None):
        return self.h.client.post(f"/jobs/{self.job}/photos", files={"file": ("x.png", data)},
                                  headers=who or self.customer)


@pytest.fixture
def m(h):
    return Market(h)


def test_open_job_reaches_technicians_of_every_business(m):
    assert m.open_ids(m.tech_a) == m.open_ids(m.tech_b) == [m.job]
    seen = m.h.client.get(f"/open-jobs/{m.job}", headers=m.tech_a).json()
    assert seen["category"] == "gas" and "customer_name" not in seen and "customer_phone" not in seen


def test_job_for_one_business_reaches_only_its_technicians(m):
    biz = m.h.client.get("/businesses/me", headers=m.owner_a).json()["business"]["id"]
    job = m.request(business_id=biz)
    assert job in m.open_ids(m.tech_a) and job not in m.open_ids(m.tech_b)
    assert m.bid(m.tech_b, job=job).status_code == 404


def test_owner_job_without_a_customer_is_not_open(m):
    job = m.h.job(m.owner_a)
    assert job["id"] not in m.open_ids(m.tech_a)


def test_ignore_hides_the_job_for_that_technician_only(m):
    url = f"/open-jobs/{m.job}/ignore"
    assert m.h.client.put(url, headers=m.tech_a).status_code == 204
    assert m.h.client.put(url, headers=m.tech_a).status_code == 204  # twice is harmless
    assert m.open_ids(m.tech_a) == [] and m.open_ids(m.tech_b) == [m.job]
    assert m.open_ids(m.tech_a, ignored=True) == [m.job]
    assert m.h.client.delete(url, headers=m.tech_a).status_code == 204
    assert m.open_ids(m.tech_a) == [m.job]


def test_several_bids_then_customer_accepts_one_with_a_note(m):
    a, b = m.bid(m.tech_a, 800).json(), m.bid(m.tech_b, 650.5, message="I have the parts").json()
    listed = m.h.client.get(f"/jobs/{m.job}/bids", headers=m.customer).json()
    assert [(x["technician_id"], x["price_bdt"]) for x in listed] == [(m.tech_a_id, 800), (m.tech_b_id, 650.5)]
    assert listed[1]["business_name"] == "B Repairs"

    r = m.accept(b["id"], note="Call before coming")
    assert r.status_code == 200, r.text
    job = m.h.client.get(f"/jobs/{m.job}", headers=m.tech_b).json()
    assert job["status"] == "assigned" and job["technician_id"] == m.tech_b_id
    assert job["agreed_price_bdt"] == 650.5 and job["scheduled_at"] and job["customer_note"] == "Call before coming"
    assert job["customer_name"] == "Test User"

    assert m.h.client.get("/bids", headers=m.tech_a).json()[0]["status"] == "rejected"
    assert m.h.client.get("/bids", headers=m.tech_b).json()[0]["status"] == "accepted"
    assert m.accept(a["id"]).status_code == 409  # only one bid can win
    assert m.open_ids(m.tech_a) == []
    assert m.h.client.get(f"/jobs/{m.job}", headers=m.tech_a).status_code == 404
    assert m.h.client.get(f"/jobs/{m.job}", headers=m.owner_b).status_code == 200  # winner's owner sees it
    assert m.h.client.get(f"/jobs/{m.job}", headers=m.owner_a).status_code == 404
    r = m.h.client.patch(f"/jobs/{m.job}/status", json={"status": "on_the_way"}, headers=m.tech_b)
    assert r.status_code == 200  # the usual progress steps follow


def test_bidding_again_changes_the_bid_and_it_can_be_withdrawn(m):
    solo, _ = m.h.solo()
    first = m.bid(solo, 800).json()
    second = m.bid(solo, 700).json()
    assert first["id"] == second["id"] and second["price_bdt"] == 700
    assert m.h.client.put(f"/open-jobs/{m.job}/ignore", headers=solo).status_code == 409
    assert m.h.client.delete(f"/open-jobs/{m.job}/bid", headers=solo).status_code == 204
    assert m.h.client.get(f"/jobs/{m.job}/bids", headers=m.customer).json() == []
    assert m.accept(first["id"]).status_code == 404


def test_bid_validation(m):
    assert m.bid(m.tech_a, 0).status_code == 422
    assert m.bid(m.tech_a, 100_000_000).status_code == 422
    assert "proposed_at" not in m.bid(m.tech_a, 5).json()  # no time in a bid


def set_visit(m, who, at=None):
    return m.h.client.patch(f"/jobs/{m.job}/visit", json={"scheduled_at": at or when()}, headers=who)


def inbox(m, who):
    return [n["kind"] for n in m.h.client.get("/notifications", headers=who).json()["items"]]


def test_customer_says_when_the_work_is_done(m):
    post = lambda **extra: m.h.client.post("/jobs", json={"title": "abc", "description": "d", **extra}, headers=m.customer)  # noqa: E731
    assert post().status_code == 422 and post(scheduled_at=when(-1)).status_code == 422
    assert post(scheduled_at="2099-01-01T10:00:00").status_code == 422  # no time zone
    assert m.h.client.get(f"/open-jobs/{m.job}", headers=m.tech_a).json()["scheduled_at"]  # seen before bidding
    bid = m.bid(m.tech_a).json()["id"]
    assert m.h.client.get("/bids", headers=m.tech_a).json()[0]["visit_at"]

    for who in (m.tech_a, m.owner_a):  # nobody but the customer sets it
        assert set_visit(m, who).status_code == 403
    assert set_visit(m, m.h.customer("other@test.com")).status_code == 404
    assert set_visit(m, m.customer, when(-1)).status_code == 422
    at = when(50)
    assert set_visit(m, m.customer, at).status_code == 200 and set_visit(m, m.customer, at).status_code == 200
    assert inbox(m, m.tech_a).count("visit_set") == 1 and inbox(m, m.owner_a).count("visit_set") == 1  # once
    assert "visit_set" not in inbox(m, m.tech_b)

    job = m.accept(bid).json()
    assert job["scheduled_at"][:16] == at[:16] and not job["can_set_visit_time"]
    assert set_visit(m, m.customer).status_code == 409  # agreed now
    r = m.h.client.patch(f"/jobs/{m.job}/status", json={"status": "on_the_way"}, headers=m.tech_a)
    assert r.status_code == 200


def test_a_passed_or_missing_date_is_renewed_before_accepting(m):
    bid = m.bid(m.tech_a).json()["id"]
    for old in (datetime.now(timezone.utc) - timedelta(hours=1), None):
        m.h.db.get(Job, m.job).scheduled_at = old
        m.h.db.commit()
        assert m.h.client.get(f"/jobs/{m.job}", headers=m.customer).json()["needs_visit_time"]
        assert m.accept(bid).status_code == 409
    assert set_visit(m, m.customer).status_code == 200 and m.accept(bid).status_code == 200


def test_owner_adds_a_job_without_a_date(m):
    job = m.h.job(m.owner_a, scheduled_at=when(5))
    assert job["scheduled_at"] is None and not job["needs_visit_time"]


def test_bids_are_private_between_businesses(m):
    m.bid(m.tech_a, 800), m.bid(m.tech_b, 650)
    assert [b["price_bdt"] for b in m.h.client.get("/bids", headers=m.owner_a).json()] == [800]
    seen = m.h.client.get(f"/open-jobs/{m.job}", headers=m.tech_a).json()
    assert seen["bid_count"] == 2 and seen["my_bid"]["price_bdt"] == 800
    assert m.h.client.get(f"/jobs/{m.job}/bids", headers=m.tech_a).status_code == 403
    assert m.h.client.get(f"/jobs/{m.job}/bids", headers=m.owner_a).status_code == 404


def test_only_the_jobs_customer_accepts(m):
    bid = m.bid(m.tech_a).json()["id"]
    assert m.accept(bid, who=m.h.customer("other@test.com")).status_code == 404
    assert m.accept(bid, who=m.tech_a).status_code == 403


def test_cannot_accept_a_deactivated_technician(m):
    a, b = m.bid(m.tech_a).json()["id"], m.bid(m.tech_b).json()["id"]
    m.h.client.patch(f"/businesses/me/technicians/{m.tech_a_id}/active", json={"is_active": False}, headers=m.owner_a)
    assert m.accept(a).status_code == 404
    assert m.accept(b).status_code == 200


def test_owner_can_still_assign_a_job_sent_to_their_business(m):
    biz = m.h.client.get("/businesses/me", headers=m.owner_a).json()["business"]["id"]
    m.job = m.request(business_id=biz)
    bid = m.bid(m.tech_a).json()["id"]
    r = m.h.client.patch(f"/jobs/{m.job}/assign", json={"technician_id": m.tech_a_id}, headers=m.owner_a)
    assert r.status_code == 200 and m.accept(bid).status_code == 409
    assert m.h.client.get("/bids", headers=m.tech_a).json()[0]["status"] == "rejected"


def test_customer_can_change_the_note_until_the_job_is_done(m):
    note = lambda text, who: m.h.client.patch(f"/jobs/{m.job}/note", json={"note": text}, headers=who)  # noqa: E731
    assert note("hi", m.customer).status_code == 409  # nobody to tell yet
    m.accept(m.bid(m.tech_a).json()["id"])
    assert note("Gate code 12", m.customer).json()["customer_note"] == "Gate code 12"
    assert note("x", m.tech_a).status_code == 403
    for s in ["on_the_way", "in_progress", "completed"]:
        m.h.client.patch(f"/jobs/{m.job}/status", json={"status": s}, headers=m.tech_a)
    assert note("late", m.customer).status_code == 409


def test_full_plan_stops_bids_on_open_jobs(m):
    for _ in range(200):
        m.h.job(m.owner_a)
    assert m.bid(m.tech_a).status_code == 403
    assert m.bid(m.tech_b).status_code == 200


def test_photos_are_seen_by_the_right_people(m):
    photo = m.photo().json()["id"]
    url = f"/jobs/{m.job}/photos/{photo}"
    for who in (m.customer, m.tech_a, m.tech_b, m.owner_a):
        r = m.h.client.get(url, headers=who)
        assert r.status_code == 200 and r.content == PNG and r.headers["content-type"] == "image/png"
    assert m.h.client.get(url, headers=m.h.customer("other@test.com")).status_code == 404
    assert m.h.client.get(url).status_code == 401
    other_job = m.request()
    assert m.h.client.get(f"/jobs/{other_job}/photos/{photo}", headers=m.customer).status_code == 404
    m.accept(m.bid(m.tech_a).json()["id"])
    assert m.h.client.get(url, headers=m.tech_a).status_code == 200
    assert m.h.client.get(url, headers=m.tech_b).status_code == 404  # lost the job
    assert m.h.client.get(url, headers=m.owner_b).status_code == 404
    assert m.h.client.delete(url, headers=m.customer).status_code == 409


def test_photo_limits(m):
    assert m.photo(b"<svg onload=alert(1)>").status_code == 415
    assert m.photo(PNG + b"0" * 5 * 1024 * 1024).status_code == 413
    assert m.photo(who=m.tech_a).status_code == 403
    ids = [m.photo().json()["id"] for _ in range(5)]
    assert m.photo().status_code == 409
    assert m.h.client.delete(f"/jobs/{m.job}/photos/{ids[0]}", headers=m.customer).status_code == 204
    assert m.photo().status_code == 201

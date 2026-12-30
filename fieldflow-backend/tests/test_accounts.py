"""The four kinds of account: who needs approval, who hears about what, adding technicians and taking jobs."""
import smtplib

import pytest

from app import mailer
from app.config import settings
from conftest import TOMORROW


@pytest.fixture
def m(h):
    h.c = h.customer()
    return h


def signup(m, email, is_team, plan=None):
    r = m.register(email, "owner", business_name="Co", is_team=is_team)
    assert r.status_code == 201 and r.json()["is_team"] is is_team
    if plan:
        m.set_plan(r.json()["business_id"], plan, team=is_team)
    return m.headers(email), r.json()["business_id"]


def add(m, owner, email, **extra):
    return m.client.post("/businesses/me/invites", headers=owner, json={
        "email": email, "full_name": "Tech " + email[:2], "phone": "01811111111", **extra})


def crew(m, owner, n):
    out = []
    for i in range(n):
        r = add(m, owner, f"t{i}@test.com")
        assert r.status_code == 201, r.text
        body = {"token": r.json()["token"], "password": "password123"}
        assert m.client.post("/auth/accept-invite", json=body).status_code == 201
        out.append(m.headers(f"t{i}@test.com"))
    return out


def request_job(m, **extra):
    r = m.client.post("/jobs", json={"title": "Fix tap", "description": "d", "scheduled_at": TOMORROW, **extra}, headers=m.c)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def bid(m, job, who, price=500, **extra):
    return m.client.put(f"/open-jobs/{job}/bid", headers=who, json={
        "price_bdt": price, **extra})


def kinds(m, who):
    return [n["kind"] for n in reversed(m.client.get("/notifications", headers=who).json()["items"])]


def last(m, who):
    return m.client.get("/notifications", headers=who).json()["items"][0]


def test_team_technicians_bid_without_the_owner(m):
    o, _ = signup(m, "o@test.com", True, "team")
    techs = crew(m, o, 5)
    assert add(m, o, "t6@test.com").status_code == 403  # five at most
    job = request_job(m)
    for i, t in enumerate(techs):
        assert bid(m, job, t, 500 + i).json()["status"] == "pending"
    offers = m.client.get(f"/jobs/{job}/bids", headers=m.c).json()
    assert len(offers) == 5  # they stand side by side
    assert kinds(m, m.c) == ["bid_received"] * 5
    assert kinds(m, o) == ["technician_joined"] * 5 + ["new_job"] + ["team_bid"] * 5
    assert m.client.get("/businesses/me", headers=o).json()["jobs_this_month"] == 1
    assert bid(m, job, techs[0], 450).json()["price_bdt"] == 450  # can change it
    assert m.client.delete(f"/open-jobs/{job}/bid", headers=techs[1]).status_code == 204  # and take it back
    r = m.client.post(f"/jobs/{job}/bids/{offers[0]['id']}/accept", json={}, headers=m.c)
    assert r.status_code == 200 and r.json()["status"] == "assigned"
    assert last(m, techs[2])["kind"] == "job_taken" and last(m, o)["kind"] == "bid_accepted"


def test_business_owner_is_asked_and_approval_wins_the_job(m):
    o, _ = signup(m, "o@test.com", False, "business")
    a, b = crew(m, o, 2)
    job = request_job(m)
    first, second = bid(m, job, a).json(), bid(m, job, b, 400).json()
    assert first["status"] == second["status"] == "awaiting_approval"
    n = last(m, o)
    assert n["kind"] == "bid_needs_approval" and n["name"] == "Tech t1" and n["job_id"] == job
    assert kinds(m, m.c) == [] and m.client.get(f"/jobs/{job}/bids", headers=m.c).json() == []
    assert m.client.post(f"/bids/{second['id']}/approve", json={}, headers=o).status_code == 200
    assert last(m, b)["kind"] == "bid_approved" and last(m, a)["kind"] == "bid_not_approved"
    assert last(m, m.c)["kind"] == "bid_received"
    r = m.client.post(f"/jobs/{job}/bids/{second['id']}/accept", json={}, headers=m.c).json()
    assert r["technician_name"] == "Tech t1" and last(m, b)["kind"] == "bid_accepted"


def test_owner_says_no_or_bids_for_a_technician(m):
    o, _ = signup(m, "o@test.com", False, "business")
    [a] = crew(m, o, 1)
    tid = m.client.get("/auth/me", headers=a).json()["id"]
    job = request_job(m)
    b = bid(m, job, a).json()
    m.client.post(f"/bids/{b['id']}/reject", headers=o)
    assert last(m, a)["kind"] == "bid_not_approved"
    assert bid(m, job, o, technician_id=tid).status_code == 200
    assert last(m, a)["kind"] == "bid_sent_for_you"


def test_business_adds_ten_technicians(m):
    o, _ = signup(m, "o@test.com", False, "business")
    crew(m, o, 8)
    assert m.client.post("/businesses/me/invites", json={"email": "x@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).status_code == 201
    assert add(m, o, "x@test.com").status_code == 201  # takes the invitation's place
    assert m.client.post("/businesses/me/invites", json={"email": "y@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).status_code == 201
    assert add(m, o, "z@test.com").status_code == 403
    assert add(m, o, "T1@test.com").status_code == 409


def test_who_may_add(m):
    t, _ = m.solo()
    assert add(m, t, "a@test.com").status_code == 403 and add(m, m.c, "a@test.com").status_code == 403


def test_take_a_job_without_bidding(m):
    o, biz = signup(m, "o@test.com", False, "business")
    a, b = crew(m, o, 2)
    outsider, _ = m.solo()
    mine = m.job(o)["id"]
    asked = request_job(m, business_id=biz)
    assert last(m, o)["kind"] == "job_requested" and kinds(m, a) == ["job_to_take", "job_to_take"]
    assert last(m, a)["job_id"] == asked
    public = request_job(m)
    take = lambda job, who: m.client.post(f"/jobs/{job}/take", headers=who).status_code  # noqa: E731
    assert [j["id"] for j in m.client.get("/jobs/to-take", headers=a).json()] == [asked, mine]
    assert m.client.get("/jobs/to-take", headers=outsider).json() == []
    assert take(public, a) == 404 and take(mine, outsider) == 404 and take(mine, o) == 403
    bid(m, asked, b)
    assert take(asked, a) == 200 and take(asked, a) == 200 and take(asked, b) == 409
    assert last(m, o)["kind"] == "job_self_assigned" and last(m, m.c)["kind"] == "technician_assigned"
    assert last(m, b)["kind"] == "job_taken"
    assert m.client.get(f"/jobs/{asked}", headers=a).json()["status"] == "assigned"
    m.set_plan(biz, "business", days=-1)
    assert take(mine, b) == 403


def test_everyone_who_can_bid_hears_about_a_new_job(m):
    paid, _ = m.solo()
    free, _ = m.solo("free@test.com", plan=None)
    request_job(m)
    assert kinds(m, paid) == ["new_job"] and kinds(m, free) == []


def test_plan_and_team_notifications(m):
    admin = m.admin()
    o, _ = signup(m, "o@test.com", False)
    assert m.client.post("/businesses/me/plan-request", json={"plan": "team"}, headers=o).status_code == 201
    n = last(m, admin)
    assert (n["kind"], n["name"], n["job_title"], n["job_id"]) == ("plan_requested", "Co", "team", None)
    rid = m.client.get("/admin/plan-requests", headers=admin).json()[0]["id"]
    m.client.post(f"/admin/plan-requests/{rid}/approve", headers=admin)
    assert last(m, o)["kind"] == "plan_activated"
    assert m.client.get("/auth/me", headers=o).json()["is_team"] is True  # the Team plan makes it a Team
    t, tid = m.technician(o)
    assert last(m, o)["kind"] == "technician_joined"
    m.client.delete(f"/businesses/me/technicians/{tid}", headers=o)
    assert last(m, t)["kind"] == "removed_from_team"
    biz = m.client.get("/auth/me", headers=o).json()["business_id"]
    m.client.patch(f"/admin/businesses/{biz}/plan", json={"plan": "business"}, headers=admin)
    assert m.client.get("/auth/me", headers=o).json()["is_team"] is False


def test_quotes_and_ratings_notify(m):
    s, _ = m.solo()
    job = request_job(m)
    m.client.post(f"/jobs/{job}/bids/{bid(m, job, s).json()['id']}/accept", json={}, headers=m.c)
    q = m.client.post(f"/jobs/{job}/quotes", headers=s, json={
        "language": "en", "items": [{"description": "Tap", "quantity": 1, "unit_price_bdt": 100}]}).json()
    m.client.post(f"/quotes/{q['id']}/send", headers=s)
    assert last(m, m.c)["kind"] == "quote_sent"
    m.client.post(f"/quotes/{q['id']}/approve", headers=m.c)
    assert last(m, s)["kind"] == "quote_approved"
    for st in ("on_the_way", "in_progress", "completed"):
        m.client.patch(f"/jobs/{job}/status", json={"status": st}, headers=s)
    m.client.put(f"/jobs/{job}/rating", json={"stars": 5}, headers=m.c)
    assert last(m, s)["kind"] == "rated" and last(m, s)["name"] == "5"


def test_code_can_be_typed_loosely(m):
    o, _ = signup(m, "o@test.com", False, "business")
    r = m.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()
    assert len(r["token"]) == 11 and r["emailed"] is False
    body = {"full_name": "Tech", "password": "password123"}
    typed = " " + r["token"].replace("-", " ").lower()
    assert m.client.post("/auth/accept-invite", json={**body, "token": typed}).status_code == 201


def test_codes_cannot_be_guessed(m):
    body = {"full_name": "Tech", "password": "password123", "token": "AAAAA-AAAAA"}
    seen = [m.client.post("/auth/accept-invite", json=body).status_code for _ in range(21)]
    assert seen == [400] * 20 + [429]


class FakeSMTP:
    sent, fail = [], False

    def __init__(self, *a, **k): ...
    def __enter__(self): return self
    def __exit__(self, *a): ...
    def starttls(self, context): assert context.check_hostname
    def login(self, user, password):
        if self.fail:
            raise smtplib.SMTPAuthenticationError(535, b"no")
        assert (user, password) == ("me@gmail.com", "abcdefgh")
    def send_message(self, message): self.sent.append(message)


def test_invitation_is_emailed(m, monkeypatch):
    monkeypatch.setattr(settings, "smtp_user", "me@gmail.com")
    monkeypatch.setattr(settings, "smtp_password", "abcd efgh")
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    o, _ = signup(m, "o@test.com", False, "business")
    r = m.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()
    [mail] = FakeSMTP.sent
    assert r["emailed"] and mail["To"] == "t@test.com" and r["link"] in mail.get_content()
    assert r["link"].endswith("/join#token=" + r["token"]) and "localhost" not in r["link"]
    monkeypatch.setattr(FakeSMTP, "fail", True)
    r = m.client.post("/businesses/me/invites", json={"email": "u@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o)
    assert r.status_code == 201 and r.json()["emailed"] is False  # the owner still gets the code
    assert mailer.send_invite("v@test.com", "Tech", "Bad\r\nBcc: x@test.com", "C", "http://x") is False


def test_change_password(m):
    o, _ = signup(m, "o@test.com", False, "business")
    [t] = crew(m, o, 1)
    change = lambda cur: m.client.patch("/auth/me/password", json={"current": cur, "new": "my-own-pass"}, headers=t)  # noqa: E731
    assert change("wrong").status_code == 400 and change("password123").status_code == 204
    assert m.login("t0@test.com").status_code == 401 and m.login("t0@test.com", "my-own-pass").status_code == 200

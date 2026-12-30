"""Paying for plans and jobs. A fake SSLCommerz answers with the shapes in its v4 documentation."""
from datetime import timedelta

import httpx
import pytest

from app import envfile, sslcommerz
from app.config import settings
from app.models import Business
from app.timeutil import as_utc, utcnow
from tests.test_bids import Market


class FakeGateway:
    def __init__(self):
        self.sessions, self.paid, self.calls, self.down = {}, {}, [], False
        self.refuse_way = False

    def pay(self, tran_id, amount=None, status="VALID", **extra):
        amount = amount or self.sessions[tran_id]["total_amount"]
        self.paid[tran_id] = {"tran_id": tran_id, "val_id": "V" + tran_id, "status": status, "amount": amount,
                              "currency_type": "BDT", "card_type": "BKASH-BKash", "risk_level": "0", **extra}

    def request(self, method, url, timeout, data=None, params=None):
        fields = data or params
        assert fields["store_id"] == "test_store" and fields["store_passwd"] == "secret"
        self.calls.append(url)
        if self.down:
            raise httpx.ConnectError("down")
        if url.endswith("/gwprocess/v4/api.php"):
            assert method == "POST"
            if self.refuse_way and "multi_card_name" in fields:
                return httpx.Response(200, json={"status": "FAILED"}, request=httpx.Request(method, url))
            self.sessions[fields["tran_id"]] = fields
            answer = {"status": "SUCCESS", "GatewayPageURL": "https://sandbox.sslcommerz.com/pay/" + fields["tran_id"]}
        elif url.endswith("/merchantTransIDvalidationAPI.php"):
            row = self.paid.get(fields["tran_id"])
            answer = {"APIConnect": "DONE", "no_of_trans_found": int(bool(row)), "element": [row] if row else []}
        else:
            answer = next(r for r in self.paid.values() if r["val_id"] == fields["val_id"])
        return httpx.Response(200, json=answer, request=httpx.Request(method, url))


@pytest.fixture
def gateway(monkeypatch):
    fake = FakeGateway()
    monkeypatch.setattr(sslcommerz.httpx, "request", fake.request)
    monkeypatch.setattr(settings, "sslcommerz_store_id", "test_store")
    monkeypatch.setattr(settings, "sslcommerz_store_password", "secret")
    return fake


@pytest.fixture
def m(h):
    return Market(h)


def finish(m, price=950):
    m.accept(m.bid(m.tech_a, price).json()["id"])
    for s in ("on_the_way", "in_progress", "completed"):
        assert m.h.client.patch(f"/jobs/{m.job}/status", json={"status": s}, headers=m.tech_a).status_code == 200


def start(m, path, who, **body):
    return m.h.client.post(f"/payments/{path}", json={"phone": "+8801711111111", **body}, headers=who)


def come_back(m, tran_id):
    """The browser returning from SSLCommerz, with data nobody should trust."""
    return m.h.client.post(f"/payments/return/{tran_id}", data={"status": "VALID", "amount": "1"}, follow_redirects=False)


def job(m, who=None):
    return m.h.client.get(f"/jobs/{m.job}", headers=who or m.customer).json()


def last(gateway):
    return list(gateway.sessions)[-1]


def test_a_real_site_without_a_store_has_no_online_payment(m, monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    finish(m)
    assert m.h.client.get("/payments/config", headers=m.customer).json() == {"online": False, "sandbox": True, "practice": False}
    r = start(m, f"jobs/{m.job}", m.customer)
    assert r.status_code == 503 and "not set up" in r.json()["detail"]
    assert start(m, "plan", m.owner_a, plan="team").status_code == 503


def practise(m, started, result="pay"):
    path = started.json()["url"].removeprefix("http://testserver").removeprefix(settings.api_url)
    assert "No real money" in m.h.client.get(path).text
    return m.h.client.post(path, data={"result": result}, follow_redirects=False)


def test_practice_payment_for_a_job_and_a_plan(m, monkeypatch):
    finish(m)
    assert m.h.client.get("/payments/config", headers=m.customer).json() == {"online": True, "sandbox": True, "practice": True}
    r = practise(m, start(m, f"jobs/{m.job}", m.customer, way="nagad"), "cancel")
    assert r.status_code == 303 and job(m)["payment"] is None
    started = start(m, f"jobs/{m.job}", m.customer, way="bkash", app=True)
    assert m.h.client.post(f"/payments/{started.json()['id']}/check", headers=m.customer).json()["status"] == "started"
    for _ in range(2):  # pressing twice changes nothing
        assert "go back to the app" in practise(m, started).text
    paid = job(m, m.tech_a)["payment"]
    assert (paid["channel"], paid["status"], paid["amount_bdt"]) == ("TEST bKash", "paid", 950)
    assert m.h.client.get("/payments/owed", headers=m.owner_a).json()[0]["amount_bdt"] == 950
    assert start(m, f"jobs/{m.job}", m.customer).status_code == 409

    solo, _ = m.h.solo(plan=None)
    started = start(m, "plan", solo, plan="solo", way="visa")
    practise(m, started)
    assert m.h.client.get("/businesses/me", headers=solo).json()["can_bid"]
    assert start(m, "plan", solo, plan="solo", way="cheque").status_code == 422

    left = start(m, "plan", solo, plan="solo", way="dbbl").json()["url"].removeprefix(settings.api_url)
    monkeypatch.setattr(settings, "sslcommerz_store_id", "s")
    monkeypatch.setattr(settings, "sslcommerz_store_password", "p")
    assert m.h.client.post(left, data={"result": "pay"}).status_code == 404  # a real store: no more practice
    assert m.h.client.get("/payments/owed", headers=m.owner_a).json() == []


def test_the_picked_method_is_passed_on(m, gateway):
    finish(m)
    start(m, f"jobs/{m.job}", m.customer, way="visa")
    assert gateway.sessions[last(gateway)]["multi_card_name"] == "visacard"
    gateway.refuse_way = True  # the store doesn't have it: every method is shown
    assert start(m, f"jobs/{m.job}", m.customer, way="dbbl").status_code == 201
    assert "multi_card_name" not in gateway.sessions[last(gateway)]


def test_admin_sets_the_store(h, tmp_path, monkeypatch):
    monkeypatch.setattr(envfile, "ENV", tmp_path / ".env")
    for name in ("sslcommerz_store_id", "sslcommerz_store_password", "sslcommerz_url"):
        monkeypatch.setattr(settings, name, getattr(settings, name))
    says, asked = {"APIConnect": "FAILED"}, []

    def request(method, url, timeout, params):
        asked.append((url, params["store_id"], params["store_passwd"]))
        if says["APIConnect"] == "down":
            raise httpx.ConnectError("down")
        return httpx.Response(200, json=says, request=httpx.Request(method, url))
    monkeypatch.setattr(sslcommerz.httpx, "request", request)
    admin = h.admin()
    put = lambda who=admin, **body: h.client.put("/admin/services", json=body, headers=who)  # noqa: E731
    store = {"sslcommerz_store_id": "field123", "sslcommerz_store_password": "field123@ssl"}
    assert put(h.customer(), **store).status_code == 403
    assert put(sslcommerz_store_id="field123").status_code == 422 and not asked
    assert put(**store).status_code == 422 and not settings.online_payment
    says["APIConnect"] = "DONE"
    r = put(**store)
    assert (r.json()["payment"], r.json()["store_id"]) == ("sandbox", "field123") and "@ssl" not in r.text
    assert "SSLCOMMERZ_STORE_PASSWORD=field123@ssl" in envfile.ENV.read_text()
    assert put(**store, sslcommerz_live=True).json()["payment"] == "live" and asked[-1][0].startswith(sslcommerz.LIVE)
    says["APIConnect"] = "down"
    assert "did not answer" in put(**store).json()["payment_problem"]


def test_plan_paid_online_turns_on_by_itself_once(m, gateway):
    solo, _ = m.h.solo(plan=None)
    m.h.client.post("/businesses/me/plan-request", json={"plan": "solo"}, headers=solo)
    r = start(m, "plan", solo, plan="solo")
    assert r.status_code == 201 and r.json()["url"].startswith("https://")
    tran = last(gateway)
    sent = gateway.sessions[tran]
    assert sent["total_amount"] == "575.00" and sent["currency"] == "BDT" and sent["cus_phone"] == "01711111111"
    assert len(tran) <= 30 and sent["success_url"].endswith("/payments/return/" + tran)

    back = come_back(m, tran)  # a forged "VALID" before any payment changes nothing
    assert back.status_code == 303 and back.headers["location"].endswith(f"/payments/{r.json()['id']}")
    assert m.h.client.get("/businesses/me", headers=solo).json()["can_bid"] is False

    gateway.pay(tran)
    for _ in range(2):
        come_back(m, tran)
    assert m.h.client.post(f"/payments/ipn/{tran}").status_code == 200
    me = m.h.client.get("/businesses/me", headers=solo).json()
    assert me["can_bid"] and me["pending_request"] is None
    m.h.db.expire_all()
    until = as_utc(m.h.db.get(Business, me["business"]["id"]).plan_expires_at)
    assert timedelta(days=29) < until - utcnow() <= timedelta(days=30)  # one month, not three
    paid = m.h.client.get(f"/payments/{r.json()['id']}", headers=solo).json()
    assert paid["status"] == "paid" and paid["channel"] == "BKASH-BKash"
    assert m.h.client.get("/payments/owed", headers=solo).json() == []  # plan money is the platform's


def test_who_can_pay_for_which_plan(m, gateway):
    assert start(m, "plan", m.owner_a, plan="solo").status_code == 422
    assert start(m, "plan", m.owner_a, plan="free").status_code == 422
    assert start(m, "plan", m.tech_a, plan="team").status_code == 403
    assert start(m, "plan", m.customer, plan="team").status_code == 403


def test_customer_pays_a_finished_job_online(m, gateway):
    assert start(m, f"jobs/{m.job}", m.customer).status_code == 409  # not finished
    finish(m, 950.5)
    assert job(m)["amount_due_bdt"] == 950.5 and job(m)["payment"] is None
    assert start(m, f"jobs/{m.job}", m.h.customer("x@test.com")).status_code == 404
    payment = start(m, f"jobs/{m.job}", m.customer).json()["id"]
    assert m.h.client.get("/auth/me", headers=m.customer).json()["phone"] == "01711111111"
    gateway.pay(last(gateway))
    r = m.h.client.post(f"/payments/{payment}/check", headers=m.customer)
    assert r.json()["channel"] == "BKASH-BKash" and r.json()["paid_at"]
    assert r.json()["status"] == "paid" and job(m, m.tech_a)["payment"]["method"] == "online"
    assert m.h.client.get("/payments/owed", headers=m.owner_a).json()[0]["amount_bdt"] == 950.5
    assert m.h.client.get("/payments/owed", headers=m.owner_b).json() == []
    assert start(m, f"jobs/{m.job}", m.customer).status_code == 409  # paid
    assert m.h.client.post(f"/payments/jobs/{m.job}/cash", json={}, headers=m.tech_a).status_code == 409
    assert m.h.client.get(f"/payments/{payment}", headers=m.owner_b).status_code == 404
    assert [p["id"] for p in m.h.client.get("/payments", headers=m.customer).json()] == [payment]
    assert m.h.client.get("/payments", headers=m.tech_a).json() == []


@pytest.mark.parametrize("change,problem", [({"amount": "10.00"}, "wrong_amount"), ({"risk_level": "1"}, "high_risk")])
def test_suspicious_payment_waits_for_the_admin(m, gateway, change, problem):
    finish(m)
    payment = start(m, f"jobs/{m.job}", m.customer).json()["id"]
    gateway.pay(last(gateway), **change)
    come_back(m, last(gateway))
    seen = m.h.client.get(f"/payments/{payment}", headers=m.customer).json()
    assert (seen["status"], seen["problem"]) == ("review", problem) and job(m)["payment"] is None
    assert job(m)["open_payment"]["id"] == payment and start(m, f"jobs/{m.job}", m.customer).status_code == 409
    assert m.h.client.post(f"/payments/{payment}/accept", headers=m.customer).status_code == 403
    admin = m.h.admin()
    assert m.h.client.post(f"/payments/{payment}/accept", headers=admin).json()["status"] == "paid"
    assert job(m)["payment"]["id"] == payment
    assert m.h.client.post(f"/payments/{payment}/accept", headers=admin).status_code == 404


def test_paying_twice_is_flagged(m, gateway):
    finish(m)
    online = start(m, f"jobs/{m.job}", m.customer).json()["id"]
    assert m.h.client.post(f"/payments/jobs/{m.job}/cash", json={}, headers=m.tech_a).status_code == 201
    gateway.pay(last(gateway))
    come_back(m, last(gateway))
    seen = m.h.client.get(f"/payments/{online}", headers=m.customer).json()
    assert (seen["status"], seen["problem"]) == ("review", "already_paid") and job(m)["payment"]["method"] == "cash"
    assert m.h.client.post(f"/payments/{online}/accept", headers=m.h.admin()).status_code == 409


def test_failed_then_paid_and_gateway_down(m, gateway):
    finish(m)
    payment = start(m, f"jobs/{m.job}", m.customer).json()["id"]
    check = lambda: m.h.client.post(f"/payments/{payment}/check", headers=m.customer)  # noqa: E731
    assert check().json()["status"] == "started"
    gateway.pay(last(gateway), status="FAILED")
    assert check().json()["status"] == "failed"
    gateway.pay(last(gateway))
    gateway.down = True
    assert check().status_code == 502 and come_back(m, last(gateway)).status_code == 303
    assert start(m, f"jobs/{m.job}", m.customer).status_code == 502
    gateway.down = False
    assert check().json()["status"] == "paid"
    assert m.h.client.post("/payments/return/nonsense", follow_redirects=False).status_code == 404


def test_cash_is_confirmed_by_the_technician_or_owner(m):
    url = f"/payments/jobs/{m.job}/cash"
    finish(m)
    assert m.h.client.post(url, json={}, headers=m.customer).status_code == 403
    assert m.h.client.post(url, json={}, headers=m.tech_b).status_code == 404
    r = m.h.client.post(url, json={"amount_bdt": 5}, headers=m.owner_a)
    assert r.json()["amount_bdt"] == 950 and r.json()["method"] == "cash"  # the agreed price counts
    assert job(m)["payment"]["amount_bdt"] == 950
    assert m.h.client.get("/payments/owed", headers=m.owner_a).json() == []  # they already have it


def test_customer_reports_cash_and_the_technician_confirms(m):
    said, received = f"/payments/jobs/{m.job}/cash-paid", f"/payments/jobs/{m.job}/cash"
    post = lambda url, who, **body: m.h.client.post(url, json=body, headers=who)  # noqa: E731
    assert post(said, m.customer).status_code == 409  # not finished
    finish(m)
    assert post(said, m.tech_a).status_code == 403
    assert post(said, m.h.customer("x@test.com")).status_code == 404
    first = post(said, m.customer).json()
    assert first["status"] == "reported" and first["amount_bdt"] == 950
    assert post(said, m.customer).json()["id"] == first["id"]  # pressing twice changes nothing
    for who in (m.customer, m.tech_a, m.owner_a):
        assert job(m, who)["payment"] is None and job(m, who)["open_payment"]["status"] == "reported"

    assert m.h.client.delete(said, headers=m.tech_b).status_code == 404
    assert m.h.client.delete(said, headers=m.tech_a).status_code == 204  # not received
    assert m.h.client.delete(said, headers=m.tech_a).status_code == 409
    seen = m.h.client.get("/payments", headers=m.customer).json()[0]
    assert (seen["status"], seen["problem"]) == ("failed", "not_received") and job(m)["open_payment"] is None
    assert job(m)["cash_refused"] is True

    second = post(said, m.customer).json()["id"]
    assert job(m)["cash_refused"] is False
    assert post(received, m.tech_a, amount_bdt=5).status_code == 409
    done = post(received, m.tech_a).json()
    assert (done["id"], done["status"]) == (second, "paid") and done["paid_at"]
    for who in (m.customer, m.tech_a, m.owner_a):
        assert job(m, who)["payment"]["id"] == second and job(m, who)["open_payment"] is None
    assert post(said, m.customer).status_code == 409 and m.h.client.delete(said, headers=m.customer).status_code == 409


def test_reported_cash_and_online_do_not_both_count(m, gateway):
    finish(m)
    online = start(m, f"jobs/{m.job}", m.customer).json()["id"]
    said = f"/payments/jobs/{m.job}/cash-paid"
    cash = m.h.client.post(said, json={}, headers=m.customer).json()["id"]
    assert start(m, f"jobs/{m.job}", m.customer).status_code == 409
    gateway.pay(last(gateway))  # the online one started before goes through
    come_back(m, last(gateway))
    assert job(m)["payment"]["id"] == online and job(m)["open_payment"] is None
    assert m.h.client.get(f"/payments/{cash}", headers=m.customer).json()["problem"] == "paid_online"
    assert m.h.client.post(f"/payments/jobs/{m.job}/cash", json={}, headers=m.tech_a).status_code == 409


def test_amount_from_quotes_or_typed_for_cash(h):
    owner = h.owner(plan="team")
    tech, tech_id = h.technician(owner)
    customer = h.customer()
    jobs = [h.job(owner, customer_email="cust@test.com")["id"] for _ in range(2)]
    q = h.client.post(f"/jobs/{jobs[0]}/quotes", json={"items": [
        {"description": "Tap", "quantity": 2, "unit_price_bdt": 150.25}, {"description": "Work", "quantity": 1, "unit_price_bdt": 500}]},
        headers=owner).json()["id"]
    h.client.post(f"/quotes/{q}/send", headers=owner)
    h.client.post(f"/quotes/{q}/approve", headers=customer)
    for j in jobs:
        h.client.patch(f"/jobs/{j}/assign", json={"technician_id": tech_id}, headers=owner)
        for s in ("on_the_way", "in_progress", "completed"):
            h.client.patch(f"/jobs/{j}/status", json={"status": s}, headers=tech)
    assert h.client.get(f"/jobs/{jobs[0]}", headers=customer).json()["amount_due_bdt"] == 800.5
    url = f"/payments/jobs/{jobs[1]}/cash"
    assert h.client.post(url, json={}, headers=tech).status_code == 422
    assert h.client.post(url + "-paid", json={}, headers=customer).status_code == 422
    assert h.client.post(url, json={"amount_bdt": 300}, headers=tech).json()["amount_bdt"] == 300

"""Everyone has a phone number, and after a bid is accepted the people on a job can call each other."""
import pytest

from app.models import User
from app.phone import clean_phone
from conftest import TOMORROW


@pytest.mark.parametrize("typed", ["01711111111", "+880 1711-111111", "8801711111111", "008801711111111", "+88 01711 111111", "০১৭১১১১১১১১"])
def test_one_form(typed):
    assert clean_phone(typed) == "01711111111"


@pytest.mark.parametrize("typed", ["", "0171111111", "017111111111", "01211111111", "abc", "+14155550100"])
def test_wrong_numbers(typed):
    with pytest.raises(ValueError):
        clean_phone(typed)


def test_nobody_signs_up_without_a_phone(h):
    for role in ("customer", "technician", "owner"):
        body = {"email": "a@test.com", "full_name": "Aaa", "password": "password123", "role": role, "business_name": "Co"}
        assert h.client.post("/auth/register", json=body).status_code == 422
        assert h.client.post("/auth/register", json={**body, "phone": "12345"}).status_code == 422
    r = h.client.post("/auth/register", json={**body, "phone": "+8801811111111"})
    assert r.status_code == 201 and r.json()["phone"] == "01811111111"


def test_an_older_account_adds_its_number_first(h):
    c = h.customer()
    h.db.query(User).update({"phone": None})
    h.db.commit()
    r = h.client.get("/jobs", headers=c)
    assert r.status_code == 403 and r.json()["detail"] == "Add your phone number first"
    assert h.client.get("/auth/me", headers=c).json()["phone"] is None
    assert h.client.patch("/auth/me/phone", json={"phone": "1"}, headers=c).status_code == 422
    assert h.client.patch("/auth/me/phone", json={"phone": "01911111111"}, headers=c).json()["phone"] == "01911111111"
    assert h.client.get("/jobs", headers=c).status_code == 200


def test_technician_chooses_the_password(h):
    o = h.owner()
    invite = lambda **k: h.client.post("/businesses/me/invites", headers=o, json={"email": "t@test.com", "full_name": "Saddam", **k})  # noqa: E731
    assert invite().status_code == 422  # the phone number is a must
    made = invite(phone="+8801811111111").json()
    seen = h.client.post("/auth/invite", json={"token": made["token"]}).json()
    assert seen == {"email": "t@test.com", "business_name": "Dhaka Plumbing", "full_name": "Saddam",
                    "phone": "01811111111", "has_account": False}
    r = h.client.post("/auth/accept-invite", json={"token": made["token"], "password": "my-own-pass"})
    assert r.status_code == 201 and r.json()["phone"] == "01811111111" and r.json()["full_name"] == "Saddam"
    assert h.login("t@test.com", "my-own-pass").status_code == 200
    assert h.client.post("/auth/invite", json={"token": made["token"]}).status_code == 400  # works once
    assert h.client.get("/businesses/me/technicians", headers=o).json()[0]["phone"] == "01811111111"


def test_who_can_call_whom(h):
    o = h.owner("o@test.com", plan="team")
    h.client.patch("/auth/me/phone", json={"phone": "01911111111"}, headers=o)
    t, tid = h.technician(o)
    c = h.customer()
    job = h.client.post("/jobs", json={"title": "Fix tap", "description": "d", "scheduled_at": TOMORROW}, headers=c).json()
    assert job["owner_phone"] is None and job["technician_phone"] is None
    shown = h.client.get(f"/open-jobs/{job['id']}", headers=t).text
    assert "01711111111" not in shown  # no numbers before the customer has chosen
    bid = h.client.put(f"/open-jobs/{job['id']}/bid", headers=o, json={
        "price_bdt": 500, "technician_id": tid})
    assert bid.status_code in (200, 201), bid.text
    r = h.client.post(f"/jobs/{job['id']}/bids/{bid.json()['id']}/accept", json={}, headers=c)
    assert r.status_code == 200, r.text
    for who in (c, o, t):
        seen = h.client.get(f"/jobs/{job['id']}", headers=who).json()
        assert (seen["customer_phone"], seen["technician_phone"], seen["owner_phone"]) == ("01711111111", "01711111111", "01911111111")

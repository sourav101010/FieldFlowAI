"""Budgets, declining a bid, technician profiles and ratings."""
from datetime import date

import pytest

from app.routers.technicians import age_on
from test_bids import PNG, Market


@pytest.fixture
def m(h):
    return Market(h)


def finish(m, tech):
    for s in ["on_the_way", "in_progress", "completed"]:
        assert m.h.client.patch(f"/jobs/{m.job}/status", json={"status": s}, headers=tech).status_code == 200


def rate(m, stars, who=None, **extra):
    return m.h.client.put(f"/jobs/{m.job}/rating", json={"stars": stars, **extra}, headers=who or m.customer)


def test_budget_reaches_the_technician(m):
    m.job = m.request(budget_bdt=1000.5)
    assert m.h.client.get(f"/open-jobs/{m.job}", headers=m.tech_a).json()["budget_bdt"] == 1000.5
    r = m.h.client.post("/jobs", json={"title": "abc", "description": "d", "budget_bdt": 0}, headers=m.customer)
    assert r.status_code == 422


def test_declined_technician_can_offer_again_and_others_stay_open(m):
    a, b = m.bid(m.tech_a, 900).json()["id"], m.bid(m.tech_b, 800).json()["id"]
    url = f"/jobs/{m.job}/bids/{a}/decline"
    assert m.h.client.post(url, headers=m.tech_a).status_code == 403
    assert m.h.client.post(url, headers=m.h.customer("other@test.com")).status_code == 404
    assert m.h.client.post(url, headers=m.customer).json()["status"] == "rejected"
    assert m.accept(a).status_code == 404
    assert m.h.client.get(f"/open-jobs/{m.job}", headers=m.tech_a).json()["my_bid"]["status"] == "rejected"
    again = m.bid(m.tech_a, 700).json()
    assert again["id"] == a and again["status"] == "pending"
    assert m.accept(b).status_code == 200


def test_cannot_accept_a_price_the_customer_has_not_seen(m):
    solo, _ = m.h.solo()
    bid = m.bid(solo, 500).json()
    m.bid(solo, 900)
    assert m.accept(bid["id"], price_bdt=500).status_code == 409
    assert m.accept(bid["id"], price_bdt=900).status_code == 200


def test_technician_builds_a_profile_customers_can_read(m):
    body = {"full_name": "Karim Mia", "date_of_birth": "1995-04-02", "gender": "male", "service_area": "Mirpur, Uttara"}
    mine = m.h.client.put("/technicians/me", json=body, headers=m.tech_a)
    assert mine.status_code == 200 and mine.json()["date_of_birth"] == "1995-04-02"
    photo = m.h.client.post("/technicians/me/photos", files={"file": ("c.png", PNG)}, data={"caption": "Licence"},
                            headers=m.tech_a).json()
    seen = m.h.client.get(f"/technicians/{m.tech_a_id}", headers=m.customer).json()
    assert (seen["full_name"], seen["gender"], seen["service_area"]) == ("Karim Mia", "male", "Mirpur, Uttara")
    assert seen["age"] >= 31 and "date_of_birth" not in seen and "email" not in seen
    assert seen["photos"] == [{"id": photo["id"], "caption": "Licence"}]
    url = f"/technicians/{m.tech_a_id}/photos/{photo['id']}"
    assert m.h.client.get(url, headers=m.customer).content == PNG
    assert m.h.client.get(url).status_code == 401
    assert m.h.client.get(f"/technicians/{m.tech_b_id}/photos/{photo['id']}", headers=m.customer).status_code == 404
    assert m.h.client.get(f"/technicians/{m.tech_a_id}", headers=m.tech_b).status_code == 404  # not for rivals
    assert m.h.client.delete(f"/technicians/me/photos/{photo['id']}", headers=m.tech_b).status_code == 404
    assert m.h.client.delete(f"/technicians/me/photos/{photo['id']}", headers=m.tech_a).status_code == 204


def test_profile_rules(m):
    def save(**kw):
        return m.h.client.put("/technicians/me", json={"full_name": "Karim", **kw}, headers=m.tech_a).status_code
    assert save() == 200  # everything but the name is optional
    assert save(date_of_birth="2099-01-01") == 422 and save(date_of_birth="1890-01-01") == 422
    assert save(gender="x") == 422
    assert m.h.client.put("/technicians/me", json={"full_name": "abc"}, headers=m.customer).status_code == 403
    customer_id = m.h.client.get("/auth/me", headers=m.customer).json()["id"]
    assert m.h.client.get(f"/technicians/{customer_id}", headers=m.customer).status_code == 404
    send = lambda data: m.h.client.post("/technicians/me/photos", files={"file": ("c", data)}, headers=m.tech_a)  # noqa: E731
    assert send(b"%PDF-1.4").status_code == 415
    assert [send(PNG).status_code for _ in range(11)] == [201] * 10 + [409]


def test_age():
    assert age_on(date(2000, 6, 15), date(2026, 6, 14)) == 25
    assert age_on(date(2000, 6, 15), date(2026, 6, 15)) == 26
    assert age_on(date(2004, 2, 29), date(2026, 2, 28)) == 21


def test_customer_rates_after_completion(m):
    m.accept(m.bid(m.tech_a).json()["id"])
    assert rate(m, 5).status_code == 409  # not finished yet
    finish(m, m.tech_a)
    assert rate(m, 0).status_code == 422 and rate(m, 6).status_code == 422
    assert rate(m, 5, who=m.tech_a).status_code == 403
    assert rate(m, 2).status_code == 200
    assert rate(m, 4, comment="Quick and tidy").json()["rating"]["stars"] == 4  # changed, not added
    m.job = m.request()
    m.accept(m.bid(m.tech_a).json()["id"])
    finish(m, m.tech_a)
    rate(m, 5)
    seen = m.h.client.get(f"/technicians/{m.tech_a_id}", headers=m.customer).json()
    assert (seen["completed_jobs"], seen["rating_average"], seen["rating_count"]) == (2, 4.5, 2)
    assert seen["reviews"][1]["comment"] == "Quick and tidy" and seen["reviews"][1]["category"] == "gas"
    m.job = m.request()
    m.bid(m.tech_a), m.bid(m.tech_b)
    offers = m.h.client.get(f"/jobs/{m.job}/bids", headers=m.customer).json()
    assert [(o["completed_jobs"], o["rating_average"]) for o in offers] == [(2, 4.5), (0, None)]


def test_owner_assigned_job_can_be_rated_too(m):
    m.job = m.h.job(m.owner_a, customer_email="cust@test.com")["id"]
    m.h.client.patch(f"/jobs/{m.job}/assign", json={"technician_id": m.tech_a_id}, headers=m.owner_a)
    finish(m, m.tech_a)
    assert rate(m, 5).status_code == 200

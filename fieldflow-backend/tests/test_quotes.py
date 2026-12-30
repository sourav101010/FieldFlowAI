ITEMS = [{"description": "Replace tap", "quantity": 2, "unit_price_bdt": 450.50},
         {"description": "Labour", "quantity": 1, "unit_price_bdt": 300}]


def _setup(h):
    o = h.owner()
    c = h.customer("cust@test.com")
    job = h.job(o, customer_email="cust@test.com")
    return o, c, job


def _quote(h, o, job, **extra):
    r = h.client.post(f"/jobs/{job['id']}/quotes", json={"items": ITEMS, **extra}, headers=o)
    assert r.status_code == 201, r.text
    return r.json()


def test_quote_totals_are_computed_in_bdt(h):
    o, _, job = _setup(h)
    q = _quote(h, o, job)
    assert q["status"] == "draft" and q["language"] == "bn"
    assert q["items"][0]["line_total_bdt"] == 901.0
    assert q["total_bdt"] == 1201.0


def test_full_approval_flow(h):
    o, c, job = _setup(h)
    q = _quote(h, o, job)
    assert h.client.post(f"/quotes/{q['id']}/send", headers=o).json()["status"] == "sent"
    r = h.client.post(f"/quotes/{q['id']}/approve", headers=c)
    assert r.status_code == 200 and r.json()["status"] == "approved" and r.json()["decided_at"]


def test_customer_can_reject(h):
    o, c, job = _setup(h)
    q = _quote(h, o, job)
    h.client.post(f"/quotes/{q['id']}/send", headers=o)
    assert h.client.post(f"/quotes/{q['id']}/reject", headers=c).json()["status"] == "rejected"


def test_customer_never_sees_drafts(h):
    o, c, job = _setup(h)
    q = _quote(h, o, job)
    assert h.client.get(f"/jobs/{job['id']}/quotes", headers=c).json() == []
    assert h.client.get(f"/quotes/{q['id']}", headers=c).status_code == 404
    h.client.post(f"/quotes/{q['id']}/send", headers=o)
    assert len(h.client.get(f"/jobs/{job['id']}/quotes", headers=c).json()) == 1


def test_cannot_decide_a_draft_or_decide_twice(h):
    o, c, job = _setup(h)
    q = _quote(h, o, job)
    assert h.client.post(f"/quotes/{q['id']}/approve", headers=c).status_code == 404  # draft is hidden
    h.client.post(f"/quotes/{q['id']}/send", headers=o)
    h.client.post(f"/quotes/{q['id']}/approve", headers=c)
    assert h.client.post(f"/quotes/{q['id']}/reject", headers=c).status_code == 409


def test_only_the_jobs_customer_can_decide(h):
    o, c, job = _setup(h)
    q = _quote(h, o, job)
    h.client.post(f"/quotes/{q['id']}/send", headers=o)
    other = h.customer("other@test.com")
    assert h.client.post(f"/quotes/{q['id']}/approve", headers=other).status_code == 404
    assert h.client.post(f"/quotes/{q['id']}/approve", headers=o).status_code == 403


def test_other_business_owner_cannot_touch_quote(h):
    o, c, job = _setup(h)
    q = _quote(h, o, job)
    o2 = h.owner("o2@test.com", "Biz Two")
    assert h.client.get(f"/quotes/{q['id']}", headers=o2).status_code == 404
    assert h.client.post(f"/quotes/{q['id']}/send", headers=o2).status_code == 404
    assert h.client.post(f"/jobs/{job['id']}/quotes", json={"items": ITEMS}, headers=o2).status_code == 404


def test_draft_can_be_edited_but_sent_cannot(h):
    o, _, job = _setup(h)
    q = _quote(h, o, job)
    r = h.client.put(f"/quotes/{q['id']}/items", json={"items": [ITEMS[1]]}, headers=o)
    assert r.status_code == 200 and r.json()["total_bdt"] == 300.0 and len(r.json()["items"]) == 1
    h.client.post(f"/quotes/{q['id']}/send", headers=o)
    assert h.client.put(f"/quotes/{q['id']}/items", json={"items": ITEMS}, headers=o).status_code == 409


def test_cannot_send_quote_for_job_without_customer(h):
    o = h.owner()
    job = h.job(o)  # walk-in customer, no account
    q = _quote(h, o, job)
    assert h.client.post(f"/quotes/{q['id']}/send", headers=o).status_code == 409


def test_quote_validation(h):
    o, _, job = _setup(h)
    url = f"/jobs/{job['id']}/quotes"
    assert h.client.post(url, json={"items": []}, headers=o).status_code == 422
    bad = {"description": "x", "quantity": 0, "unit_price_bdt": 10}
    assert h.client.post(url, json={"items": [bad]}, headers=o).status_code == 422
    neg = {"description": "x", "quantity": 1, "unit_price_bdt": -5}
    assert h.client.post(url, json={"items": [neg]}, headers=o).status_code == 422
    assert h.client.post(url, json={"items": ITEMS, "language": "fr"}, headers=o).status_code == 422

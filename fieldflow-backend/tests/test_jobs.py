
from conftest import TOMORROW


def test_owner_creates_job_and_it_starts_new(h):
    o = h.owner()
    job = h.job(o)
    assert job["status"] == "new" and job["technician_id"] is None


def test_customer_requests_job_from_a_business(h):
    o = h.owner()
    biz_id = h.client.get("/businesses/me", headers=o).json()["business"]["id"]
    c = h.customer()
    r = h.client.post("/jobs", json={"title": "AC not cooling", "description": "d", "business_id": biz_id, "scheduled_at": TOMORROW}, headers=c)
    assert r.status_code == 201 and r.json()["business_id"] == biz_id
    assert len(h.client.get("/jobs", headers=o).json()) == 1  # owner sees it


def test_customer_request_without_a_business_is_open(h):
    c = h.customer()
    r = h.client.post("/jobs", json={"title": "abc", "description": "d", "category": "gas", "scheduled_at": TOMORROW}, headers=c)
    assert r.status_code == 201
    assert r.json()["business_id"] is None and r.json()["category"] == "gas"
    assert h.client.post("/jobs", json={"title": "abc", "description": "d", "business_id": 999, "scheduled_at": TOMORROW},
                         headers=c).status_code == 404
    assert h.client.post("/jobs", json={"title": "abc", "description": "d", "category": "magic"},
                         headers=c).status_code == 422


def test_owner_links_customer_by_email(h):
    o = h.owner()
    c = h.customer("cust@test.com")
    job = h.job(o, customer_email="cust@test.com")
    assert [j["id"] for j in h.client.get("/jobs", headers=c).json()] == [job["id"]]
    assert h.client.post("/jobs", json={"title": "abc", "description": "d", "customer_email": "no@test.com"},
                         headers=o).status_code == 422


def test_assign_then_full_status_flow(h):
    o = h.owner()
    t, tid = h.technician(o)
    job = h.job(o)
    r = h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    assert r.json()["status"] == "assigned" and r.json()["technician_id"] == tid
    for nxt in ["on_the_way", "in_progress", "completed"]:
        r = h.client.patch(f"/jobs/{job['id']}/status", json={"status": nxt}, headers=t)
        assert r.status_code == 200 and r.json()["status"] == nxt


def test_cannot_skip_status_steps_or_go_backwards(h):
    o = h.owner()
    t, tid = h.technician(o)
    job = h.job(o)
    url = f"/jobs/{job['id']}/status"
    assert h.client.patch(url, json={"status": "assigned"}, headers=o).status_code == 409  # still new
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    assert h.client.patch(url, json={"status": "completed"}, headers=t).status_code == 409  # skipping
    h.client.patch(url, json={"status": "on_the_way"}, headers=t)
    assert h.client.patch(url, json={"status": "assigned"}, headers=t).status_code == 409  # backwards


def test_cannot_assign_technician_from_another_business(h):
    o1 = h.owner("o1@test.com", "Biz One")
    o2 = h.owner("o2@test.com", "Biz Two")
    _, other_tid = h.technician(o2, "t2@test.com")
    job = h.job(o1)
    r = h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": other_tid}, headers=o1)
    assert r.status_code == 422


def test_cannot_reassign_after_work_starts(h):
    o = h.owner()
    t, tid = h.technician(o)
    job = h.job(o)
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    h.client.patch(f"/jobs/{job['id']}/status", json={"status": "on_the_way"}, headers=t)
    r = h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    assert r.status_code == 409


def test_visibility_is_scoped_per_role(h):
    o1 = h.owner("o1@test.com", "Biz One")
    o2 = h.owner("o2@test.com", "Biz Two")
    t1, tid1 = h.technician(o1, "t1@test.com")
    job = h.job(o1)
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid1}, headers=o1)
    assert h.client.get(f"/jobs/{job['id']}", headers=o1).status_code == 200
    assert h.client.get(f"/jobs/{job['id']}", headers=t1).status_code == 200
    assert h.client.get(f"/jobs/{job['id']}", headers=o2).status_code == 404       # other business
    assert h.client.get(f"/jobs/{job['id']}", headers=h.customer()).status_code == 404  # unrelated customer
    assert h.client.get("/jobs", headers=o2).json() == []


def test_unassigned_technician_cannot_see_or_change_job(h):
    o = h.owner()
    t1, tid1 = h.technician(o, "t1@test.com")
    # second technician on a plan that allows it
    h.client.patch(f"/admin/businesses/1/plan", json={"plan": "team"}, headers=h.admin())
    t2, _ = h.technician(o, "t2@test.com")
    job = h.job(o)
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid1}, headers=o)
    assert h.client.get(f"/jobs/{job['id']}", headers=t2).status_code == 404
    assert h.client.patch(f"/jobs/{job['id']}/status", json={"status": "on_the_way"}, headers=t2).status_code == 404


def test_list_filters_by_status_and_paginates(h):
    o = h.owner(plan="team")
    t, tid = h.technician(o)
    a, b = h.job(o), h.job(o, title="Second job")
    h.client.patch(f"/jobs/{a['id']}/assign", json={"technician_id": tid}, headers=o)
    assert [j["id"] for j in h.client.get("/jobs?status=assigned", headers=o).json()] == [a["id"]]
    assert len(h.client.get("/jobs?limit=1", headers=o).json()) == 1
    assert [j["id"] for j in h.client.get("/jobs?limit=1&offset=1", headers=o).json()] == [a["id"]]
    assert [j["id"] for j in h.client.get("/jobs", headers=t).json()] == [a["id"]]
    assert h.client.get("/jobs?limit=0", headers=o).status_code == 422

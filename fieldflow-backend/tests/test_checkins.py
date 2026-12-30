def _assigned_job(h):
    o = h.owner()
    t, tid = h.technician(o)
    job = h.job(o)
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    return o, t, tid, job


def test_technician_checks_in_with_gps(h):
    o, t, tid, job = _assigned_job(h)
    r = h.client.post(f"/jobs/{job['id']}/checkins", json={"latitude": 23.8103, "longitude": 90.4125}, headers=t)
    assert r.status_code == 201
    assert r.json()["technician_id"] == tid and r.json()["latitude"] == 23.8103


def test_owner_sees_checkins_in_order(h):
    o, t, _, job = _assigned_job(h)
    for lat in (23.1, 23.2):
        h.client.post(f"/jobs/{job['id']}/checkins", json={"latitude": lat, "longitude": 90.0}, headers=t)
    rows = h.client.get(f"/jobs/{job['id']}/checkins", headers=o).json()
    assert [r["latitude"] for r in rows] == [23.1, 23.2]


def test_invalid_coordinates_rejected(h):
    _, t, _, job = _assigned_job(h)
    url = f"/jobs/{job['id']}/checkins"
    assert h.client.post(url, json={"latitude": 91, "longitude": 90}, headers=t).status_code == 422
    assert h.client.post(url, json={"latitude": 23, "longitude": 181}, headers=t).status_code == 422


def test_checkin_blocked_on_new_or_completed_jobs(h):
    o, t, _, job = _assigned_job(h)
    h.set_plan(1, "team")
    new_job = h.job(o, title="Unassigned job")
    body = {"latitude": 23.8, "longitude": 90.4}
    assert h.client.post(f"/jobs/{new_job['id']}/checkins", json=body, headers=t).status_code == 404
    for s in ["on_the_way", "in_progress", "completed"]:
        h.client.patch(f"/jobs/{job['id']}/status", json={"status": s}, headers=t)
    assert h.client.post(f"/jobs/{job['id']}/checkins", json=body, headers=t).status_code == 409


def test_other_technician_cannot_check_in_and_customer_cannot_read(h):
    o, t, _, job = _assigned_job(h)
    h.client.patch("/admin/businesses/1/plan", json={"plan": "team"}, headers=h.admin())
    t2, _ = h.technician(o, "t2@test.com")
    body = {"latitude": 23.8, "longitude": 90.4}
    assert h.client.post(f"/jobs/{job['id']}/checkins", json=body, headers=t2).status_code == 404
    assert h.client.get(f"/jobs/{job['id']}/checkins", headers=h.customer()).status_code == 403
    assert h.client.post(f"/jobs/{job['id']}/checkins", json=body, headers=o).status_code == 403

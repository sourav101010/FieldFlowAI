def test_dashboard_belongs_to_team_and_business(h):
    o = h.owner()
    assert h.client.get("/businesses/me/dashboard", headers=o).status_code == 403
    h.set_plan(1, "team")
    tech, tid = h.technician(o)
    c = h.customer()
    job = h.job(o, customer_email="cust@test.com")
    h.job(o, title="Second job")
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    for s in ("on_the_way", "in_progress", "completed"):
        assert h.client.patch(f"/jobs/{job['id']}/status", json={"status": s}, headers=tech).status_code == 200
    d = h.client.get("/businesses/me/dashboard", headers=o).json()
    assert d["jobs_by_status"]["completed"] == 1 and d["jobs_by_status"]["new"] == 1 and d["waiting_payment"] == 1
    assert h.client.post(f"/payments/jobs/{job['id']}/cash", json={"amount_bdt": 700}, headers=tech).status_code == 201
    h.client.put(f"/jobs/{job['id']}/rating", json={"stars": 4}, headers=c)
    d = h.client.get("/businesses/me/dashboard", headers=o).json()
    assert d["earned_this_month_bdt"] == 700 and d["waiting_payment"] == 0 and d["rating_average"] == 4
    assert d["technicians"][0] == {"id": tid, "full_name": "Tech Person", "active_jobs": 0, "completed_jobs": 1,
                                   "rating_average": 4.0, "rating_count": 1}
    assert h.client.get("/businesses/me/dashboard", headers=tech).status_code == 403
    h.set_plan(1, "team", days=-1)
    assert h.client.get("/businesses/me/dashboard", headers=o).status_code == 403

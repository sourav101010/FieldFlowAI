"""Role guard (NFR2): the wrong role gets 403 and no token gets 401."""


def test_endpoints_require_authentication(h):
    for method, url in [("get", "/jobs"), ("post", "/jobs"), ("get", "/businesses/me"),
                        ("get", "/admin/users"), ("post", "/businesses/me/invites")]:
        assert getattr(h.client, method)(url).status_code == 401, url


def test_customer_cannot_use_owner_endpoints(h):
    c = h.customer()
    assert h.client.post("/businesses/me/invites", json={"email": "x@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=c).status_code == 403
    assert h.client.get("/businesses/me/technicians", headers=c).status_code == 403


def test_technician_cannot_create_jobs_or_invites(h):
    o = h.owner()
    t, _ = h.technician(o)
    assert h.client.post("/jobs", json={"title": "abc", "description": "d"}, headers=t).status_code == 403
    assert h.client.post("/businesses/me/invites", json={"email": "x@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=t).status_code == 403


def test_non_admin_cannot_use_admin_endpoints(h):
    for hd in (h.owner(), h.customer()):
        assert h.client.get("/admin/users", headers=hd).status_code == 403

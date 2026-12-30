from datetime import timedelta

from app.models import Invite
from app.timeutil import utcnow


def test_owner_invites_and_technician_joins(h):
    o = h.owner()
    t, tid = h.technician(o)
    me = h.client.get("/auth/me", headers=t).json()
    assert me["role"] == "technician" and me["business_id"] is not None
    techs = h.client.get("/businesses/me/technicians", headers=o).json()
    assert [x["id"] for x in techs] == [tid]


def test_token_is_stored_hashed(h, db):
    o = h.owner()
    token = h.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()["token"]
    assert db.query(Invite).one().token_hash != token


def test_invite_cannot_be_reused(h):
    o = h.owner()
    token = h.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()["token"]
    body = {"token": token, "full_name": "Tech", "password": "password123"}
    assert h.client.post("/auth/accept-invite", json=body).status_code == 201
    assert h.client.post("/auth/accept-invite", json=body).status_code == 400


def test_wrong_or_expired_token_rejected(h, db):
    o = h.owner()
    token = h.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()["token"]
    body = {"full_name": "Tech", "password": "password123"}
    assert h.client.post("/auth/accept-invite", json={**body, "token": "nope"}).status_code == 400
    db.query(Invite).one().expires_at = utcnow() - timedelta(hours=1)
    db.commit()
    assert h.client.post("/auth/accept-invite", json={**body, "token": token}).status_code == 400


def test_cannot_invite_existing_account(h):
    o = h.owner()
    h.customer("cust@test.com")
    assert h.client.post("/businesses/me/invites", json={"email": "cust@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).status_code == 409


def test_revoked_invite_stops_working(h):
    o = h.owner()
    inv = h.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()
    assert h.client.delete(f"/businesses/me/invites/{inv['id']}", headers=o).status_code == 204
    body = {"token": inv["token"], "full_name": "Tech", "password": "password123"}
    assert h.client.post("/auth/accept-invite", json=body).status_code == 400


def test_reinviting_replaces_the_old_invite(h):
    o = h.owner()
    first = h.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o).json()
    h.client.post("/businesses/me/invites", json={"email": "t@test.com", "full_name": "Tech", "phone": "01711111111"}, headers=o)
    body = {"token": first["token"], "full_name": "Tech", "password": "password123"}
    assert h.client.post("/auth/accept-invite", json=body).status_code == 400
    assert len(h.client.get("/businesses/me/invites", headers=o).json()) == 1


def test_owner_can_deactivate_technician_and_they_are_locked_out(h):
    o = h.owner()
    t, tid = h.technician(o)
    r = h.client.patch(f"/businesses/me/technicians/{tid}/active", json={"is_active": False}, headers=o)
    assert r.status_code == 200 and r.json()["id"] == tid
    assert h.client.get("/auth/me", headers=t).status_code == 401


def test_owner_cannot_touch_another_business_technician(h):
    o1 = h.owner("o1@test.com", "Biz One")
    o2 = h.owner("o2@test.com", "Biz Two")
    _, tid = h.technician(o1)
    r = h.client.patch(f"/businesses/me/technicians/{tid}/active", json={"is_active": False}, headers=o2)
    assert r.status_code == 404

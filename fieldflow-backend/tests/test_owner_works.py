"""The owner of a Team or a Business may choose to do jobs too."""
import pytest

from conftest import PASSWORD, TOMORROW


def works(h, owner, on=True, **who):
    return h.client.patch("/businesses/me/work-as-technician", json={"works_as_technician": on, **who}, headers=owner)


@pytest.fixture(params=["team", "business"])
def company(h, request):
    owner = h.owner(plan=request.param)
    me = h.client.get("/auth/me", headers=owner).json()
    h.set_plan(me["business_id"], request.param, team=request.param == "team")
    return owner, me["id"]


def ask(h, customer):
    return h.client.post("/jobs", json={"title": "Tap leaks", "description": "d", "scheduled_at": TOMORROW}, headers=customer).json()["id"]


def crew(h, owner):
    return [t["id"] for t in h.client.get("/businesses/me/technicians", headers=owner).json()]


def test_owner_bids_wins_and_does_the_job(h, company):
    owner, me = company
    customer = h.customer()
    job = ask(h, customer)
    bid = lambda: h.client.put(f"/open-jobs/{job}/bid", json={"price_bdt": 500, "technician_id": me}, headers=owner)
    assert bid().status_code == 422 and crew(h, owner) == []  # off until the owner turns it on
    assert works(h, owner).json()["works_as_technician"] is True and crew(h, owner) == [me]
    b = bid().json()
    assert b["status"] == "pending"
    offer = h.client.get(f"/jobs/{job}/bids", headers=customer).json()[0]
    assert offer["technician_id"] == me and h.client.get(f"/technicians/{me}", headers=customer).status_code == 200
    assert h.client.post(f"/jobs/{job}/bids/{b['id']}/accept", json={}, headers=customer).json()["technician_id"] == me
    assert works(h, owner, False).status_code == 409  # not in the middle of a job
    assert h.client.post(f"/jobs/{job}/checkins", json={"latitude": 23.8, "longitude": 90.4}, headers=owner).status_code == 201
    assert [j["id"] for j in h.client.get("/jobs", params={"mine": True}, headers=owner).json()] == [job]
    for s in ("on_the_way", "in_progress", "completed"):
        assert h.client.patch(f"/jobs/{job}/status", json={"status": s}, headers=owner).status_code == 200
    assert h.client.put(f"/jobs/{job}/rating", json={"stars": 5}, headers=customer).status_code == 200
    assert works(h, owner, False).status_code == 200 and crew(h, owner) == []
    assert h.client.get(f"/technicians/{me}", headers=customer).json()["completed_jobs"] == 1  # history stays


def usage(h, owner):
    u = h.client.get("/businesses/me", headers=owner).json()
    return u["technicians_used"], u["technicians_limit"]


def set_active(h, owner, tech, on):
    return h.client.patch(f"/businesses/me/technicians/{tech}/active", json={"is_active": on}, headers=owner)


def signs_in(h, email):
    return h.client.post("/auth/login", data={"username": email, "password": PASSWORD}).status_code == 200


def fill(h, owner):
    return [h.technician(owner, f"t{n}@test.com")[1] for n in range(usage(h, owner)[1])]


def test_owner_uses_a_place_and_gives_it_back(h, company):
    owner, me = company
    techs = fill(h, owner)
    limit = len(techs)
    assert limit in (5, 10) and usage(h, owner) == (limit, limit)
    r = works(h, owner)  # full: someone has to make room first
    assert r.status_code == 409 and "Choose who to deactivate" in r.json()["detail"]
    assert not h.client.get("/auth/me", headers=owner).json()["works_as_technician"]

    assert works(h, owner, deactivate_id=techs[2]).json()["works_as_technician"] is True
    assert usage(h, owner) == (limit, limit)
    people = h.client.get("/businesses/me/technicians", headers=owner).json()
    active = [p["id"] for p in people if p["is_active"]]
    assert len(active) == limit and me in active and techs[2] not in active  # the owner and one technician fewer
    assert [p["id"] for p in people if p["sits_out_for_owner"]] == [techs[2]] and not signs_in(h, "t2@test.com")

    # No way around it: not by activating, not by adding someone.
    assert set_active(h, owner, techs[2], True).status_code == 403
    r = h.client.post("/businesses/me/invites", json={"email": "more@test.com", "full_name": "One More", "phone": "01711111111"}, headers=owner)
    assert r.status_code == 403 and "the owner uses one" in r.json()["detail"]

    r = works(h, owner, False)  # stopping needs a click on who comes back
    assert r.status_code == 409 and h.client.get("/auth/me", headers=owner).json()["works_as_technician"]
    assert works(h, owner, False, activate_id=techs[2]).json()["works_as_technician"] is False
    assert usage(h, owner) == (limit, limit) and signs_in(h, "t2@test.com") and crew(h, owner) == techs
    news = h.client.get("/notifications", headers=h.headers("t2@test.com")).json()
    assert "active_again" in str(news)


def test_owner_with_a_free_place_needs_nobody_to_leave(h, company):
    owner, me = company
    h.technician(owner)
    assert works(h, owner).status_code == 200 and usage(h, owner)[0] == 2
    assert works(h, owner, False).status_code == 200 and usage(h, owner)[0] == 1


def test_another_technician_may_get_the_place(h, company):
    owner, me = company
    techs = fill(h, owner)
    works(h, owner, deactivate_id=techs[0])
    set_active(h, owner, techs[1], False)
    assert set_active(h, owner, techs[0], True).status_code == 200  # t1's place, so nobody waits for the owner's
    assert works(h, owner, False).status_code == 200
    assert works(h, owner, deactivate_id=techs[3]).status_code == 200
    assert works(h, owner, False, activate_id=techs[1]).status_code == 200


def test_a_busy_or_strange_technician_cannot_be_chosen(h, company):
    owner, me = company
    techs = fill(h, owner)
    job = h.job(owner)["id"]
    h.client.patch(f"/jobs/{job}/assign", json={"technician_id": techs[0]}, headers=owner)
    busy = {p["id"]: p["has_unfinished_jobs"] for p in h.client.get("/businesses/me/technicians", headers=owner).json()}
    assert busy[techs[0]] and not busy[techs[1]]
    assert works(h, owner, deactivate_id=techs[0]).status_code == 409
    assert works(h, owner, deactivate_id=h.solo()[1]).status_code == 404
    assert works(h, owner, deactivate_id=me).status_code == 404
    assert not h.client.get("/auth/me", headers=owner).json()["works_as_technician"]


def test_owner_turned_on_before_this_rule_can_put_it_right(h, company):
    from app.models import User
    owner, me = company
    techs = fill(h, owner)
    h.db.get(User, me).works_as_technician = True
    h.db.commit()
    used, limit = usage(h, owner)
    assert used == limit + 1
    assert works(h, owner, deactivate_id=techs[0]).status_code == 200 and usage(h, owner) == (limit, limit)


def test_owner_takes_or_is_given_a_company_job(h, company):
    owner, me = company
    first, second = h.job(owner)["id"], h.job(owner)["id"]
    assert h.client.post(f"/jobs/{first}/take", headers=owner).status_code == 403
    works(h, owner)
    assert {j["id"] for j in h.client.get("/jobs/to-take", headers=owner).json()} == {first, second}
    assert h.client.post(f"/jobs/{first}/take", headers=owner).json()["technician_id"] == me
    assert h.client.patch(f"/jobs/{second}/assign", json={"technician_id": me}, headers=owner).json()["technician_id"] == me


def test_others_cannot_and_owner_checks_in_only_at_own_jobs(h, company):
    owner, me = company
    _, tech = h.technician(owner)
    works(h, owner)
    job = h.job(owner)["id"]
    h.client.patch(f"/jobs/{job}/assign", json={"technician_id": tech}, headers=owner)
    assert h.client.post(f"/jobs/{job}/checkins", json={"latitude": 23.8, "longitude": 90.4}, headers=owner).status_code == 403
    assert works(h, h.customer()).status_code == 403 and works(h, h.solo()[0]).status_code == 403
    assert h.client.delete(f"/businesses/me/technicians/{me}", headers=owner).status_code == 404


def test_stopping_closes_waiting_bids(h, company):
    owner, me = company
    customer = h.customer()
    job = ask(h, customer)
    works(h, owner)
    h.client.put(f"/open-jobs/{job}/bid", json={"price_bdt": 500, "technician_id": me}, headers=owner)
    assert works(h, owner, False).status_code == 200
    assert h.client.get(f"/jobs/{job}/bids", headers=customer).json() == []

"""Profile pictures: anyone can add one, and only the right people see it."""
from test_bids import PNG, Market


def put(h, who, data=PNG):
    return h.client.put("/pictures/me", files={"file": ("me.png", data)}, headers=who)


def test_every_kind_of_user_adds_changes_and_removes_a_picture(h):
    solo, _ = h.solo()
    team, business = h.owner("t@test.com", "T", plan="team"), h.owner("b@test.com", "B", plan="business")
    people = [h.customer(), solo, team, business, h.technician(team, "tt@test.com")[0], h.technician(business, "bt@test.com")[0]]
    seen = set()
    for who in people:
        assert h.client.get("/auth/me", headers=who).json()["picture_id"] is None
        first = put(h, who).json()["picture_id"]
        assert h.client.get("/auth/me", headers=who).json()["picture_id"] == first
        r = h.client.get(f"/pictures/{first}", headers=who)
        assert r.content == PNG and r.headers["content-type"] == "image/png"
        assert put(h, who, PNG + b"new").status_code == 200
        seen.add(h.client.get("/auth/me", headers=who).json()["picture_id"])
    assert len(seen) == len(people)
    mine = h.client.get("/auth/me", headers=people[0]).json()["picture_id"]
    assert h.client.delete("/pictures/me", headers=people[0]).json()["picture_id"] is None
    assert h.client.get(f"/pictures/{mine}", headers=people[0]).status_code == 404
    assert h.client.delete("/pictures/me", headers=people[0]).status_code == 200


def test_only_photos_and_only_when_signed_in(h):
    c = h.customer()
    assert put(h, c, b"<svg/>").status_code == 415
    assert put(h, c, PNG + b"0" * 5 * 1024 * 1024).status_code == 413
    pid = put(h, c).json()["picture_id"]
    assert h.client.get(f"/pictures/{pid}").status_code == 401


def test_who_sees_whose_picture(h):
    m = Market(h)
    pic = {n: put(h, w).json()["picture_id"] for n, w in
           {"customer": m.customer, "tech": m.tech_a, "owner": m.owner_a}.items()}
    see = lambda name, who: h.client.get(f"/pictures/{pic[name]}", headers=who).status_code  # noqa: E731
    bid = m.bid(m.tech_a).json()
    assert bid["technician_picture"] == pic["tech"] and see("tech", m.customer) == 200  # technicians have a public profile
    assert see("customer", m.tech_a) == 404 and see("owner", m.customer) == 404  # nothing agreed yet
    job = m.accept(bid["id"]).json()
    assert (job["customer_picture"], job["technician_picture"], job["owner_picture"]) == (pic["customer"], pic["tech"], pic["owner"])
    assert [see("customer", w) for w in (m.tech_a, m.owner_a, m.tech_b, m.owner_b)] == [200, 200, 404, 404]
    assert see("owner", m.customer) == 200 and see("owner", m.tech_a) == 200 and see("owner", m.owner_b) == 404
    assert h.client.get(f"/technicians/{m.tech_a_id}", headers=m.customer).json()["picture_id"] == pic["tech"]

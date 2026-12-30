import pytest

from app import locations
from conftest import TOMORROW


def find(client, q):
    r = client.get("/locations", params={"q": q})
    assert r.status_code == 200
    return r.json()


def test_all_of_bangladesh(client):
    districts = find(client, "")
    assert len(districts) == 64 and districts[0]["en"] == "Dhaka"
    kinds = [i[0] for i in locations.PLACES]
    assert kinds.count("u") > 490 and kinds.count("n") > 4500


@pytest.mark.parametrize("q, first", [
    ("mirpur", "Mirpur, Dhaka"), ("মিরপুর ঢাকা", "Mirpur, Dhaka"), ("savar", "Savar, Dhaka"), ("Comilla", "Cumilla"),
    ("chittagong", "Chattogram"), ("coxs bazar", "Cox's Bazar"), ("কুমিল্লা", "Cumilla"), ("dhanmondi, dhaka", "Dhanmondi, Dhaka"),
    ("পল\u09cdলব\u09c0", "Pallabi, Dhaka"), ("উত্তর গুনাইঘর", "North Gunaighor, Debidwar, Cumilla")])
def test_search(client, q, first):
    assert find(client, q)[0]["en"] == first


def test_search_edges(client):
    assert find(client, "zzzz") == [] and len(find(client, "a")) == 20
    one, two = "\u09a2\u09be\u0995\u09be", "\u09ac\u09be\u09a1\u09cd\u09a1\u09be"
    assert find(client, f"{two} {one}")[0]["en"] == "Badda, Dhaka"
    assert find(client, "খাগড\u09bcাছড\u09bcি") == find(client, "খাগ\u09dcাছ\u09dcি") != []


def test_job_has_a_place_and_technicians_filter(h):
    c = h.customer()
    s, _ = h.solo()
    ids = {q: find(h.client, q)[0]["id"] for q in ("dhaka", "mirpur dhaka", "savar", "sylhet")}
    for title, place in (("In Mirpur", ids["mirpur dhaka"]), ("In Dhaka", ids["dhaka"]), ("In Sylhet", ids["sylhet"]), ("No place", None)):
        r = h.client.post("/jobs", json={"title": title, "description": "d", "location_id": place, "scheduled_at": TOMORROW}, headers=c)
        assert r.status_code == 201, r.text
    assert h.client.get("/jobs", headers=c).json()[-1]["location"]["bn"] == "মিরপুর, ঢাকা"

    def seen(q=None):
        r = h.client.get("/open-jobs", params={"location": ids[q]} if q else {}, headers=s)
        return [j["title"] for j in reversed(r.json())]
    assert len(seen()) == 4
    assert seen("dhaka") == ["In Mirpur", "In Dhaka", "No place"]
    assert seen("mirpur dhaka") == ["In Mirpur", "In Dhaka", "No place"]
    assert seen("savar") == ["In Dhaka", "No place"]
    assert h.client.get("/open-jobs?location=x", headers=s).status_code == 422
    assert h.client.post("/jobs", json={"title": "abc", "description": "d", "location_id": "x"}, headers=c).status_code == 422

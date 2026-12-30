import httpx
import pytest

from app import geocode

MIRPUR = {"name": "", "address": {"house_number": "12", "road": "Road 3", "neighbourhood": "Block C", "suburb": "Mirpur 10", "city": "Dhaka",
                                  "state_district": "Dhaka District", "state": "Dhaka Division", "postcode": "1216", "country": "Bangladesh", "country_code": "bd"}}


@pytest.fixture
def osm(monkeypatch):
    """Stands in for Nominatim: set .answer, read .asked."""
    class Osm:
        answer, asked = MIRPUR, []

    def get(url, *, params, headers, timeout):
        Osm.asked.append((params, headers))
        if isinstance(Osm.answer, Exception):
            raise Osm.answer
        return httpx.Response(200, json=Osm.answer, request=httpx.Request("GET", url))
    Osm.asked = []
    monkeypatch.setattr(geocode.httpx, "get", get)
    monkeypatch.setattr(geocode.time, "sleep", lambda s: None)
    geocode._known.clear()
    return Osm


def here(client, lat=23.8069, lon=90.3687, **more):
    return client.get("/locations/here", params={"lat": lat, "lon": lon, **more})


def test_gps_point_becomes_an_address(client, osm):
    r = here(client).json()
    assert r["address"] == "Road 3, Block C" and r["location"]["en"] == "Mirpur 10, Dhaka" and r["exact"]
    here(client, lat=23.80691)  # ten centimetres on: not asked again
    assert len(osm.asked) == 1 and "FieldFlow" in osm.asked[0][1]["User-Agent"]
    here(client, lang="bn")
    assert osm.asked[1][0]["accept-language"] == "bn"


@pytest.mark.parametrize("address, place", [
    ({"village": "X", "county": "Savar Upazila", "state_district": "Dhaka District", "state": "Dhaka Division"}, "Savar, Dhaka"),
    ({"town": "Kaliakair", "county": "Kaliakair Upazila", "state_district": "Gazipur District", "state": "Dhaka Division"}, "Kaliakair, Gazipur"),
    ({"city": "Chittagong", "suburb": "Agrabad", "state": "Chittagong Division"}, "Agrabad, Chattogram"),
    ({"suburb": "মিরপুর", "city": "ঢাকা", "state_district": "ঢাকা জেলা"}, "Mirpur, Dhaka"),
    ({"road": "Mirpur Road", "suburb": "Dhanmondi", "city": "Dhaka"}, "Dhanmondi, Dhaka"),
    ({"suburb": "Bandar", "city": "Barishal"}, "Bandar, Barishal")])
def test_place_from_our_list(client, osm, address, place):
    osm.answer = {"address": {**address, "country_code": "bd"}}
    assert here(client).json()["location"]["en"] == place


def test_without_the_service_the_district_is_filled_in(client, osm):
    osm.answer = httpx.ConnectError("no internet")
    r = here(client, 24.9, 91.87).json()
    assert r == {"address": None, "location": r["location"], "exact": False} and r["location"]["en"] == "Sylhet"


def test_outside_bangladesh_and_limit(client, osm):
    assert here(client, 51.5, -0.1).status_code == 422 and not osm.asked
    osm.answer = {"address": {"city": "Kolkata", "country_code": "in"}}
    assert here(client, 22.57, 88.36).status_code == 422
    codes = [here(client, 23.8 + i / 1000).status_code for i in range(61)]
    assert codes[-1] == 429


def test_map_page(client):
    page = client.get("/map")
    assert page.status_code == 200 and "tile.openstreetmap.org" in page.text and "OpenStreetMap contributors" in page.text
    assert "/*JS*/" not in page.text and len(page.text) > 150_000

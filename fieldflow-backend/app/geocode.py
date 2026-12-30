"""Turns a point on the map into an address, with OpenStreetMap's free Nominatim service.

Its rules (https://operations.osmfoundation.org/policies/nominatim/): at most one question a second for everybody together,
a name for the program, no asking twice for the same point, and "© OpenStreetMap contributors" next to the answer.
"""
import logging
import re
import threading
import time
from collections import OrderedDict

import httpx

from . import locations
from .config import settings

log = logging.getLogger("fieldflow.geocode")
AGENT = "FieldFlowAI/0.16 (home repair student project)"
# Kinds of words around a name: "Savar Upazila", "Dhaka Metropolitan", "ঢাকা জেলা"
_KIND = re.compile(r"\b(district|upazila|thana|union|subdistrict|metropolitan|city corporation|city|sadar upazila)\b|জেলা|উপজেলা|থানা|ইউনিয়ন|মহানগর", re.I)
_WIDE = {"state", "region", "country", "country_code", "postcode", "ISO3166-2-lvl4", "ISO3166-2-lvl5"}
_STREET = ("road", "pedestrian", "footway", "residential")
_AREA = ("neighbourhood", "quarter", "hamlet", "village", "suburb", "city_district", "town")
_lock = threading.Lock()
_last = 0.0
_known: OrderedDict[tuple, dict] = OrderedDict()


def in_bangladesh(lat: float, lon: float) -> bool:
    return 20.5 <= lat <= 26.7 and 88.0 <= lon <= 92.7


def _ask(lat: float, lon: float, lang: str) -> dict | None:
    """Nominatim's answer, or None when it can't be had."""
    global _last
    if not settings.geocode_url:
        return None
    key = (lat, lon, lang)
    if key in _known:
        return _known[key]
    with _lock:
        if key in _known:
            return _known[key]
        time.sleep(max(0.0, _last + 1 - time.monotonic()))
        try:
            res = httpx.get(f"{settings.geocode_url}/reverse", timeout=6, headers={"User-Agent": AGENT},
                            params={"format": "jsonv2", "lat": lat, "lon": lon, "zoom": 18, "addressdetails": 1, "accept-language": lang})
            res.raise_for_status()
            found = res.json()
        except (httpx.HTTPError, ValueError) as e:
            log.warning("Address lookup: %s", type(e).__name__)
            return None
        finally:
            _last = time.monotonic()
        _known[key] = found
        if len(_known) > 2000:
            _known.popitem(last=False)
        return found


def _name(text: str) -> str:
    return locations._plain(_KIND.sub(" ", text)) or locations._plain(text)


def match_place(address: dict) -> str | None:
    """The place in our own list that fits OpenStreetMap's address best: the one whose name and surroundings appear most."""
    names = [_name(v) for k, v in address.items() if k not in _WIDE and k not in _STREET and isinstance(v, str)]
    if not names:
        return None
    best, best_score = None, (0, 0)
    for place_id, own in locations._NAMES.items():
        at = next((i for i, n in enumerate(names) if n in own), None)
        if at is None:
            continue
        around = locations.parents(place_id)
        if around and set(own) & set(locations._NAMES[around[0]]):
            continue  # "Savar, Savar, Dhaka": the wider one is what people mean
        # Many unions and areas share a name, so everything around it must fit too, each to a different part of the address.
        rest = names[:at] + names[at + 1:]
        if any(not set(rest) & set(locations._NAMES[p]) for p in around):
            continue
        score = (len(around), -at)
        if best is None or score > best_score:
            best, best_score = place_id, score
    return best


def nearest_district(lat: float, lon: float) -> str:
    return min(locations.CENTRES, key=lambda i: (locations.CENTRES[i][0] - lat) ** 2 + ((locations.CENTRES[i][1] - lon) * 0.92) ** 2)


def look_up(lat: float, lon: float, lang: str) -> dict:
    """{"address": street and area, or None if unknown, "location": a place from our list, "exact": bool}"""
    found = _ask(round(lat, 4), round(lon, 4), lang) or {}  # four decimals: about ten metres
    address = found.get("address")
    if not isinstance(address, dict):
        return {"address": None, "location": locations.describe(nearest_district(lat, lon)), "exact": False}
    if address.get("country_code", "bd") != "bd":
        return {"address": None, "location": None, "exact": False}
    place = match_place(address)
    used = {n for p in ([place, *locations.parents(place)] if place else []) for n in locations._NAMES[p]}
    street = next((address[k] for k in _STREET if address.get(k)), None)
    # Not the shop or house number that happens to be nearest: that is rarely the person's own. They add theirs.
    parts = [address.get("amenity"), street, *(address.get(k) for k in _AREA)]
    line: list[str] = []
    for part in parts:
        # The place itself is shown next to the address, so it isn't repeated here.
        if part and _name(part) not in used and part not in line and part not in ", ".join(line):
            line.append(part)
    return {"address": ", ".join(line)[:255] or None,
            "location": locations.describe(place or nearest_district(lat, lon)), "exact": place is not None}

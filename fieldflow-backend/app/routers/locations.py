from functools import lru_cache
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import HTMLResponse

from .. import geocode, locations
from ..config import settings
from ..ratelimit import map_limiter
from ..schemas import HereOut, LocationOut

router = APIRouter(tags=["locations"])
STATIC = Path(__file__).parent.parent / "static"


@router.get("/locations", response_model=list[LocationOut])
def search_locations(q: str = Query(default="", max_length=80)):
    """Finds any place in Bangladesh by its Bangla or English name. No sign-in needed. Empty: all districts."""
    return locations.search(q)


@router.get("/locations/here", response_model=HereOut)
def address_here(request: Request, lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180), lang: Literal["en", "bn"] = "en"):
    """The address at a GPS point or under the pin on the map. No sign-in needed. The point is not stored."""
    if not geocode.in_bangladesh(lat, lon):
        raise HTTPException(422, "This place is outside Bangladesh")
    map_limiter.use(request.client.host if request.client else "unknown", 60, 300, "Too many map searches. Try again in a few minutes.")
    here = geocode.look_up(lat, lon, lang)
    if here["location"] is None:
        raise HTTPException(422, "This place is outside Bangladesh")
    return here


@lru_cache(maxsize=1)
def _map_page(tiles: str) -> str:
    page = (STATIC / "map.html").read_text(encoding="utf-8")
    for mark, text in (("/*CSS*/", (STATIC / "leaflet.css").read_text(encoding="utf-8")),
                       ("/*JS*/", (STATIC / "leaflet.js").read_text(encoding="utf-8")), ("/*TILES*/", tiles)):
        page = page.replace(mark, text, 1)
    return page


@router.get("/map", response_class=HTMLResponse, include_in_schema=False)
def map_page():
    """The map with a pin that the website and the app show when someone chooses an address."""
    return HTMLResponse(_map_page(settings.map_tiles_url), headers={"Cache-Control": "public, max-age=3600"})

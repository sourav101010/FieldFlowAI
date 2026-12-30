"""Every district, upazila and union of Bangladesh, and the areas of the big cities.

locations.json has one row per place: id, id of the place it lies in, English name, Bangla name, other spellings.
"""
import json
from functools import lru_cache
from pathlib import Path

ROWS = json.loads((Path(__file__).parent / "locations.json").read_text(encoding="utf-8"))
PLACES = {r[0]: r for r in ROWS}
DIVISION_CITIES = ("Dhaka", "Chattogram", "Khulna", "Rajshahi", "Sylhet", "Barishal", "Rangpur", "Mymensingh")
# The middle of each district, for when only a GPS point is known.
CENTRES = {
    "d1": (23.468, 91.179), "d2": (23.023, 91.384), "d3": (23.957, 91.112), "d4": (22.656, 92.175), "d5": (22.87, 91.099),
    "d6": (23.233, 90.671), "d7": (22.942, 90.841), "d8": (22.335, 91.834), "d9": (21.443, 91.974), "d10": (23.119, 91.985),
    "d11": (22.195, 92.218), "d12": (24.453, 89.701), "d13": (23.999, 89.234), "d14": (24.847, 89.378), "d15": (24.372, 88.563),
    "d16": (24.421, 89.0), "d17": (25.096, 89.04), "d18": (24.597, 88.278), "d19": (24.833, 88.925), "d20": (23.166, 89.208),
    "d21": (22.718, 89.069), "d22": (23.762, 88.632), "d23": (23.173, 89.513), "d24": (23.64, 88.842), "d25": (23.901, 89.12),
    "d26": (23.487, 89.42), "d27": (22.816, 89.569), "d28": (22.652, 89.786), "d29": (23.545, 89.154), "d30": (22.642, 90.2),
    "d31": (22.36, 90.33), "d32": (22.578, 89.998), "d33": (22.7, 90.373), "d34": (22.686, 90.648), "d35": (22.159, 90.126),
    "d36": (24.89, 91.87), "d37": (24.483, 91.777), "d38": (24.375, 91.416), "d39": (25.066, 91.395), "d40": (23.932, 90.715),
    "d41": (24.002, 90.426), "d42": (23.206, 90.348), "d43": (23.634, 90.496), "d44": (24.264, 89.918), "d45": (24.445, 90.777),
    "d46": (23.86, 90.002), "d47": (23.712, 90.411), "d48": (23.544, 90.535), "d49": (23.757, 89.644), "d50": (23.164, 90.19),
    "d51": (23.005, 89.827), "d52": (23.607, 89.843), "d53": (26.341, 88.554), "d54": (25.622, 88.635), "d55": (25.917, 89.453),
    "d56": (25.932, 88.856), "d57": (25.329, 89.528), "d58": (26.034, 88.462), "d59": (25.756, 89.244), "d60": (25.805, 89.636),
    "d61": (25.02, 90.015), "d62": (24.747, 90.407), "d63": (24.938, 89.938), "d64": (24.871, 90.728),
}
_children: dict[str, list[str]] = {}
for _id, _parent, *_ in ROWS:
    if _parent:
        _children.setdefault(_parent, []).append(_id)


def parents(place_id: str) -> list[str]:
    """The places this one lies in, nearest first."""
    found = []
    while parent := PLACES[place_id][1]:
        found.append(parent)
        place_id = parent
    return found


@lru_cache(maxsize=8192)
def describe(place_id: str | None) -> dict | None:
    """The id with the full name in both languages, such as "Mirpur, Dhaka". None for a place that isn't known."""
    if place_id not in PLACES:
        return None
    chain = [PLACES[i] for i in (place_id, *parents(place_id))]
    return {"id": place_id, "en": ", ".join(r[2] for r in chain), "bn": ", ".join(r[3] for r in chain)}


def nearby(place_id: str) -> set[str]:
    """The place, everything inside it, and the wider places around it: a job marked only "Dhaka" may be in Mirpur."""
    found, todo = set(parents(place_id)), [place_id]
    while todo:
        found.add(here := todo.pop())
        todo += _children.get(here, [])
    return found


def _plain(text: str) -> str:
    # The letters ড় ঢ় য় can be typed as one sign or two.
    text = text.lower().replace("\u09dc", "\u09a1\u09bc").replace("\u09dd", "\u09a2\u09bc").replace("\u09df", "\u09af\u09bc")
    return " ".join("".join(" " if c in ",.()-/" else c for c in text if c not in "'’").split())


_NAMES = {r[0]: [_plain(n) for n in (r[2], r[3], *r[4].split())] for r in ROWS}
_ORDER = {"d": 0, "c": 1, "u": 2, "n": 3}  # district, city area, upazila, union


def _all_words(place_id: str) -> str:
    return " " + " ".join(n for i in (place_id, *parents(place_id)) for n in _NAMES[i])


_WORDS = {i: _all_words(i) for i in PLACES}


def search(text: str, limit: int = 20) -> list[dict]:
    """Places whose name, or the name of a place around them, has every typed word. Nothing typed: all districts."""
    typed = _plain(text)
    if not typed:
        districts = [r for r in ROWS if r[1] is None]
        districts.sort(key=lambda r: (DIVISION_CITIES.index(r[2]) if r[2] in DIVISION_CITIES else 99, r[2]))
        return [describe(r[0]) for r in districts]
    words = typed.split()
    hits = []
    for i, all_words in _WORDS.items():
        if all(" " + w in all_words for w in words):
            own = _NAMES[i]
            closeness = 0 if typed in own else 1 if any(n.startswith(typed) for n in own) \
                else 2 if any(" " + words[0] in " " + n for n in own) else 3
            hits.append((closeness, _ORDER[i[0]], PLACES[i][2], i))
    return [describe(h[3]) for h in sorted(hits)[:limit]]

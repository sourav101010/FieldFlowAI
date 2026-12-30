"""The website and the app carry a copy of the plans for when the backend can't be reached. It must match the real plans."""
import json
import re
from pathlib import Path

import pytest


@pytest.mark.parametrize("app", ["fieldflow-web", "fieldflow-mobile"])
def test_copy_matches_the_backend(client, app):
    file = Path(__file__).parents[2] / app / "src" / "plans.ts"
    if not file.exists():
        pytest.skip("only the backend is here")
    rows = re.findall(r"^  (\{ plan: .*\}),$", file.read_text(encoding="utf-8"), re.M)
    assert [json.loads(re.sub(r"(\w+): ", r'"\1": ', r)) for r in rows] == client.get("/plans").json()

"""Turning Google sign-in on, and what the button says while it is off."""
import httpx
import pytest

from app.config import Settings, settings
from app import envfile, gemini
from app.envfile import client_id_problem as problem, save

ID = "1234567890-abc123def.apps.googleusercontent.com"


def test_only_a_client_id_is_accepted():
    assert problem(ID) is None
    assert "secret" in problem("GOCSPX-abcdef")
    assert problem("") and problem("https://" + ID) and problem(ID + " x")


def test_only_its_own_line_changes(tmp_path):
    env = tmp_path / ".env"
    (tmp_path / ".env.example").write_text("SECRET_KEY=x\nGOOGLE_CLIENT_ID=\nGEMINI_API_KEY=\n")
    save({"GOOGLE_CLIENT_ID": ID}, env)
    assert env.read_text().splitlines() == ["SECRET_KEY=x", "GEMINI_API_KEY=", f"GOOGLE_CLIENT_ID={ID}"]
    env.write_text("\ufeffGEMINI_API_KEY=mine\nGOOGLE_CLIENT_ID=old", encoding="utf-8")  # Notepad adds this first character
    save({"GOOGLE_CLIENT_ID": ID}, env)
    assert env.read_text(encoding="utf-8").splitlines() == ["GEMINI_API_KEY=mine", f"GOOGLE_CLIENT_ID={ID}"]


def test_the_button_knows_when_it_is_not_set_up(client, monkeypatch):
    config = lambda: client.get("/auth/google/config").json()
    monkeypatch.setattr(settings, "google_client_id", "")
    monkeypatch.setattr(settings, "environment", "development")
    assert config() == {"client_id": None, "setup": True}
    monkeypatch.setattr(settings, "environment", "production")
    assert config() == {"client_id": None, "setup": False}  # visitors of a real site see no unfinished button
    monkeypatch.setattr(settings, "google_client_id", ID)
    assert config() == {"client_id": ID, "setup": False}


OFF = {"payment": "practice", "store_id": None, "payment_problem": None}
KEY = "AIza" + "x" * 35


@pytest.fixture
def services(h, tmp_path, monkeypatch):
    """The admin's page, writing to a .env of its own."""
    env = tmp_path / ".env"
    env.write_text("SECRET_KEY=mine\n")
    monkeypatch.setattr(envfile, "ENV", env)
    for name in ("google_client_id", "gemini_api_key"):
        monkeypatch.setattr(settings, name, "")
    admin = h.admin()
    put = lambda who=admin, **body: h.client.put("/admin/services", json=body, headers=who)
    return h, admin, env, put


def test_admin_turns_google_on_without_a_restart(services):
    h, admin, env, put = services
    assert h.client.get("/admin/services", headers=admin).json() | OFF == {"google_client_id": None, "ai_on": False, "ai_problem": None} | OFF
    assert put(google_client_id="GOCSPX-abc").status_code == 422
    assert put(google_client_id=f" {ID} ").json()["google_client_id"] == ID
    assert h.client.get("/auth/google/config").json()["client_id"] == ID
    assert env.read_text() == f"SECRET_KEY=mine\nGOOGLE_CLIENT_ID={ID}\n"


def test_the_gemini_key_is_tried_before_it_is_kept(services, monkeypatch):
    h, admin, env, put = services
    answers = []
    monkeypatch.setattr(gemini, "_ask", lambda model, body, key: answers.pop(0))
    refused = httpx.Response(400, text="API key not valid. Please pass a valid API key.")
    answers[:] = [refused]
    r = put(gemini_api_key=KEY)
    assert r.status_code == 422 and "refused" in r.json()["detail"] and "GEMINI" not in env.read_text() and not gemini.is_on()
    answers[:] = [httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "OK"}]}}]})]
    r = put(gemini_api_key=KEY)
    assert r.json() | OFF == {"google_client_id": None, "ai_on": True, "ai_problem": None} | OFF
    assert KEY not in r.text and f"GEMINI_API_KEY={KEY}" in env.read_text() and gemini.is_on()
    answers[:] = [httpx.Response(429, text="quota")] * 3  # a good key at its limit is kept, and the page says so
    assert "limit" in put(gemini_api_key=KEY).json()["ai_problem"]


def test_only_an_admin_and_only_real_keys(services):
    h, admin, env, put = services
    assert put(h.owner(), gemini_api_key=KEY).status_code == 403
    assert h.client.get("/admin/services").status_code == 401
    assert put(gemini_api_key=KEY + "\nSECRET_KEY=stolen").status_code == 422  # can't write other lines
    assert put(gemini_api_key="short").status_code == 422
    assert env.read_text() == "SECRET_KEY=mine\n"


def test_an_empty_line_in_env_uses_fieldflows_own_client(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "")
    assert problem(Settings().google_client_id) is None
    monkeypatch.setenv("GOOGLE_CLIENT_ID", ID)
    assert Settings().google_client_id == ID

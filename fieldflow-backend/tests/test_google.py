import pytest

from app import google_auth
from app.config import settings

CLAIMS = {"email": "rahim@gmail.com", "email_verified": True, "name": "Rahim"}


@pytest.fixture
def google(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "test-id")
    claims = dict(CLAIMS)
    monkeypatch.setattr(google_auth.id_token, "verify_oauth2_token", lambda *a, **k: claims)
    return claims


def post(client, **extra):
    return client.post("/auth/google", json={"credential": "x", **extra})


def test_sign_up_then_sign_in(client, google):
    assert post(client).status_code == 404
    assert post(client, role="owner", business_name="Rahim AC").status_code == 422  # Google gives no phone number
    r = post(client, role="owner", business_name="Rahim AC", phone="01711111111")
    assert r.status_code == 200 and r.json()["user"]["business_id"]
    assert post(client).json()["user"]["id"] == r.json()["user"]["id"]


def test_admin_and_untrusted_email_refused(client, google):
    assert post(client, role="admin", phone="01711111111").status_code == 403
    google["email"] = "rahim@example.com"
    assert post(client, role="customer").status_code == 401


def test_off_without_client_id(client, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "")
    assert post(client).status_code == 503

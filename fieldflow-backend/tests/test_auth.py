import time

from jose import jwt

from app.config import settings
from app.models import User


def test_register_and_login(h):
    assert h.register("owner@test.com", "owner", business_name="Dhaka Plumbing").status_code == 201
    r = h.login("owner@test.com")
    assert r.status_code == 200 and r.json()["user"]["role"] == "owner"


def test_password_is_stored_hashed(h, db):
    h.register("c@test.com")
    stored = db.query(User).filter_by(email="c@test.com").one().password_hash
    assert stored != "password123" and stored.startswith("$2")


def test_wrong_password_rejected(h):
    h.register("c@test.com")
    assert h.login("c@test.com", "wrongpass1").status_code == 401


def test_duplicate_email_rejected(h):
    assert h.register("c@test.com").status_code == 201
    assert h.register("c@test.com").status_code == 409


def test_admin_cannot_self_register(h):
    assert h.register("a@test.com", "admin").status_code == 403


def test_technician_can_sign_up_independently(h):
    r = h.register("t@test.com", "technician")
    assert r.status_code == 201 and r.json()["is_solo"] is True
    account = h.client.get("/businesses/me", headers=h.headers("t@test.com")).json()
    assert account["business"]["plan"] == "free" and account["can_bid"] is False


def test_owner_needs_business_name(h):
    assert h.register("o@test.com", "owner").status_code == 422


def test_short_password_rejected(h):
    r = h.client.post("/auth/register", json={"email": "c@test.com", "full_name": "Cee", "password": "short"})
    assert r.status_code == 422


def test_password_over_72_bytes_rejected(h):
    bangla = "পাসওয়ার্ড" * 4  # fewer than 72 characters but more than 72 bytes
    r = h.client.post("/auth/register", json={"email": "c@test.com", "full_name": "Cee", "password": bangla})
    assert r.status_code == 422


def test_language_is_saved(h):
    hd = h.owner()
    assert h.client.patch("/auth/me/language", json={"language": "en"}, headers=hd).json()["language"] == "en"
    assert h.client.get("/auth/me", headers=h.headers("owner@test.com")).json()["language"] == "en"


def test_language_rejects_other_values(h):
    hd = h.customer()
    assert h.client.patch("/auth/me/language", json={"language": "fr"}, headers=hd).status_code == 422


def test_default_language_is_bangla(h):
    h.register("c@test.com")
    assert h.login("c@test.com").json()["user"]["language"] == "bn"


def test_me_requires_token(h):
    assert h.client.get("/auth/me").status_code == 401


def test_expired_token_rejected(h):
    h.register("c@test.com")
    uid = h.login("c@test.com").json()["user"]["id"]
    expired = jwt.encode({"sub": str(uid), "exp": int(time.time()) - 60}, settings.secret_key, "HS256")
    r = h.client.get("/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert r.status_code == 401


def test_token_signed_with_wrong_key_rejected(h):
    h.register("c@test.com")
    uid = h.login("c@test.com").json()["user"]["id"]
    forged = jwt.encode({"sub": str(uid), "exp": int(time.time()) + 600}, "not-the-real-key", "HS256")
    assert h.client.get("/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_blocked_user_cannot_login_or_use_old_token(h, db):
    hd = h.customer()
    db.query(User).filter_by(email="cust@test.com").one().is_active = False
    db.commit()
    assert h.client.get("/auth/me", headers=hd).status_code == 401
    assert h.login("cust@test.com").status_code == 403


def test_login_is_throttled_after_repeated_failures(h):
    h.register("c@test.com")
    for _ in range(settings.login_max_attempts):
        assert h.login("c@test.com", "badpassword").status_code == 401
    r = h.login("c@test.com", "badpassword")
    assert r.status_code == 429 and "Retry-After" in r.headers
    assert h.login("c@test.com").status_code == 429  # even the right password waits


def test_successful_login_resets_throttle(h):
    h.register("c@test.com")
    for _ in range(settings.login_max_attempts - 1):
        h.login("c@test.com", "badpassword")
    assert h.login("c@test.com").status_code == 200
    for _ in range(settings.login_max_attempts - 1):
        assert h.login("c@test.com", "badpassword").status_code == 401


def test_production_refuses_weak_secret():
    import pytest
    from app.config import Settings
    with pytest.raises(RuntimeError):
        Settings(environment="production", secret_key="dev-only-change-me").validate_runtime()
    with pytest.raises(RuntimeError):
        Settings(environment="production", secret_key="too-short").validate_runtime()
    Settings(environment="production", secret_key="x" * 40).validate_runtime()  # fine
    Settings(environment="development", secret_key="dev-only-change-me").validate_runtime()  # fine


def test_health(h):
    assert h.client.get("/health").json() == {"status": "ok"}


def test_sign_up_must_say_which_kind_of_account(client):
    body = {"email": "x@test.com", "full_name": "Test User", "password": "password123", "phone": "01711111111"}
    assert client.post("/auth/register", json=body).status_code == 422  # not quietly a customer
    assert client.post("/auth/register", json={**body, "role": "customer"}).status_code == 201

"""Real tokens, signed here with a key of our own that stands in for Google's, go through the real check."""
import time

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from google.auth import crypt, jwt
from google.oauth2 import id_token

from app.config import settings

CLIENT = "123-abc.apps.googleusercontent.com"


def key():
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = private.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                serialization.NoEncryption())
    public = private.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    return crypt.RSASigner.from_string(pem, key_id="k1"), public.decode()


SIGNER, PUBLIC = key()
STRANGER, _ = key()


@pytest.fixture(autouse=True)
def google(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", CLIENT)
    monkeypatch.setattr(id_token, "_fetch_certs", lambda *_: {"k1": PUBLIC})


def token(signer=SIGNER, **changes):
    now = int(time.time())
    return jwt.encode(signer, {"iss": "https://accounts.google.com", "aud": CLIENT, "sub": "1", "email": "rahim@gmail.com",
                               "email_verified": True, "name": "Rahim", "iat": now, "exp": now + 3600, **changes}).decode()


def post(client, credential, **extra):
    return client.post("/auth/google", json={"credential": credential, **extra})


def test_config_gives_the_client_id(client):
    assert client.get("/auth/google/config").json() == {"client_id": CLIENT, "setup": False}


def test_a_real_token_signs_up_and_signs_in(client):
    assert post(client, token()).status_code == 404
    r = post(client, token(), role="technician", phone="01711111111")
    assert r.status_code == 200 and r.json()["user"]["email"] == "rahim@gmail.com" and r.json()["user"]["is_solo"]
    again = post(client, token()).json()
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {again['access_token']}"})
    assert me.json()["id"] == r.json()["user"]["id"]


def test_a_computer_clock_that_is_a_little_slow_is_fine(client):
    assert post(client, token(iat=int(time.time()) + 20), role="customer", phone="01711111111").status_code == 200


@pytest.mark.parametrize("bad", [
    dict(signer=STRANGER), dict(aud="someone-else"), dict(iss="https://evil.example"),
    dict(iat=int(time.time()) - 7200, exp=int(time.time()) - 3600), dict(email_verified=False)])
def test_other_tokens_are_refused(client, bad):
    assert post(client, token(**bad), role="customer", phone="01711111111").status_code == 401

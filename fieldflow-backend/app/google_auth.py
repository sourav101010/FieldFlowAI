"""Checks the ID token that Google's sign-in button gives the browser."""
from fastapi import HTTPException
from google.auth import exceptions
from google.auth.transport import requests
from google.oauth2 import id_token

from .config import settings


def verify(credential: str) -> dict:
    if not settings.google_client_id:
        raise HTTPException(503, "Google sign-in is not set up")
    try:
        claims = id_token.verify_oauth2_token(credential, requests.Request(), settings.google_client_id,
                                               clock_skew_in_seconds=30)  # home computers are often a little off
    except exceptions.TransportError:
        raise HTTPException(503, "Google did not answer. Try again in a moment.")
    except (ValueError, exceptions.GoogleAuthError):
        raise HTTPException(401, "Google sign-in failed")
    # Only trust addresses Google itself runs (Gmail or Workspace), so nobody can claim another's account.
    email = claims.get("email", "")
    if not claims.get("email_verified") or not (email.endswith("@gmail.com") or claims.get("hd")):
        raise HTTPException(401, "Use a Gmail or Google Workspace account")
    return claims

"""The three SSLCommerz v4 calls this app needs. Documentation: https://developer.sslcommerz.com/doc/v4/

The store ID and password come from .env (SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD).
"""
import logging
from dataclasses import dataclass

import httpx

from .config import settings

logging.getLogger("httpx").setLevel(logging.WARNING)  # its INFO lines would print the store password

MIN_BDT, MAX_BDT = 10, 500_000  # what one SSLCommerz payment can be
SANDBOX, LIVE = "https://sandbox.sslcommerz.com", "https://securepay.sslcommerz.com"
# What SSLCommerz's page shows first after someone picked a method here (multi_card_name in its documentation, which has
# no name for Nagad alone).
SHOW = {"bkash": "mobilebank", "nagad": "mobilebank", "dbbl": "dbbl_nexus,dbblmobilebanking", "visa": "visacard",
        "mastercard": "mastercard"}
PAID = ("VALID", "VALIDATED")


class GatewayError(Exception):
    """SSLCommerz could not be reached or refused the request."""


@dataclass(frozen=True)
class Result:
    status: str  # "paid", "failed" or "waiting"
    amount_bdt: float = 0
    val_id: str | None = None
    channel: str | None = None  # for example "BKASH-BKash" or "VISA-Dutch Bangla"
    risky: bool = False


def _call(method: str, path: str, fields: dict, base: str | None = None) -> dict:
    fields = {"store_id": settings.sslcommerz_store_id, "store_passwd": settings.sslcommerz_store_password, **fields}
    try:
        r = httpx.request(method, (base or settings.sslcommerz_url).rstrip("/") + path, timeout=20,
                          **({"data": fields} if method == "POST" else {"params": fields}))
        r.raise_for_status()
        answer = r.json()
    except (httpx.HTTPError, ValueError) as e:
        raise GatewayError(type(e).__name__) from None  # the message could hold the address with the password
    if not isinstance(answer, dict):
        raise GatewayError("unexpected answer")
    return answer


def start(*, tran_id: str, amount_bdt: float, product: str, name: str, email: str, phone: str, address: str,
          way: str | None = None) -> str:
    """Open a payment session. Returns the address of the page where the person pays.

    That page offers whichever methods the store has: bKash, Nagad, DBBL, Visa, Mastercard and others. With `way` it shows
    only that kind, or everything when the store doesn't have it.
    """
    back = f"{settings.api_url.rstrip('/')}/payments/return/{tran_id}"
    fields = {
        "total_amount": f"{amount_bdt:.2f}", "currency": "BDT", "tran_id": tran_id,
        "success_url": back, "fail_url": back, "cancel_url": back,
        "ipn_url": f"{settings.api_url.rstrip('/')}/payments/ipn/{tran_id}",
        "emi_option": "0", "shipping_method": "NO", "num_of_item": "1",
        "product_name": product[:250], "product_category": "Service", "product_profile": "non-physical-goods",
        "cus_name": name[:50], "cus_email": email[:50], "cus_phone": phone[:20], "cus_add1": address[:50],
        "cus_city": "Dhaka", "cus_postcode": "1000", "cus_country": "Bangladesh"}
    answer = _call("POST", "/gwprocess/v4/api.php", {**fields, "multi_card_name": SHOW[way]} if way else fields)
    if way and str(answer.get("status")).upper() != "SUCCESS":
        answer = _call("POST", "/gwprocess/v4/api.php", fields)
    url = str(answer.get("GatewayPageURL") or "")
    if str(answer.get("status")).upper() != "SUCCESS" or not url.startswith(("https://", "http://localhost")):
        raise GatewayError(str(answer.get("failedreason") or "no payment page")[:200])
    return url


def try_store(store_id: str, password: str, url: str) -> str | None:
    """None when SSLCommerz knows this store. Raises GatewayError when it could not be asked."""
    answer = _call("GET", "/validator/api/merchantTransIDvalidationAPI.php", {
        "tran_id": "FFhello", "format": "json", "store_id": store_id, "store_passwd": password}, url)
    state = str(answer.get("APIConnect")).upper()
    if state == "INACTIVE":
        return "This SSLCommerz store is not active yet"
    return None if state == "DONE" else "SSLCommerz does not accept this store ID and password"


def check(tran_id: str) -> Result:
    """Ask SSLCommerz itself what happened. Nothing the browser says is trusted."""
    found = _call("GET", "/validator/api/merchantTransIDvalidationAPI.php", {"tran_id": tran_id, "format": "json"})
    rows = [r for r in found.get("element") or [] if isinstance(r, dict) and r.get("tran_id") == tran_id]
    paid = next((r for r in rows if r.get("status") in PAID and r.get("val_id")), None)
    if not paid:
        # Someone can fail once and then pay in the same session, so only an all-failed answer counts as failed.
        failed = rows and all(r.get("status") in ("FAILED", "CANCELLED", "EXPIRED") for r in rows)
        return Result("failed" if failed else "waiting")
    v = _call("GET", "/validator/api/validationserverAPI.php", {"val_id": paid["val_id"], "v": "1", "format": "json"})
    if v.get("status") not in PAID or v.get("tran_id") != tran_id or v.get("currency_type") != "BDT":
        return Result("waiting")
    try:
        amount = float(v["amount"])
    except (KeyError, TypeError, ValueError):
        return Result("waiting")
    return Result("paid", amount, str(paid["val_id"])[:50], str(v.get("card_type") or "")[:50] or None,
                  str(v.get("risk_level", "0")) != "0")

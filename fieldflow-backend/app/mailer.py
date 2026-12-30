"""Emails an invitation code. Stays off while SMTP_USER and SMTP_PASSWORD are empty in .env."""
import logging
import smtplib
import socket
import ssl
from email.message import EmailMessage
from urllib.parse import urlsplit

from .config import settings

log = logging.getLogger(__name__)
TIMEOUT = 10


def _own_address() -> str | None:
    """This computer's address on the Wi-Fi. Nothing is sent: the socket only asks which address would be used."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
    except OSError:
        return None


def join_link(code: str) -> str:
    """"localhost" would be the technician's own device, so the link names this computer instead. WEB_URL overrides it."""
    base = settings.web_url.rstrip("/")
    parts = urlsplit(base)
    if parts.hostname in ("localhost", "127.0.0.1") and (address := _own_address()):
        base = f"{parts.scheme}://{address}" + (f":{parts.port}" if parts.port else "")
    return f"{base}/join#token={code}"


def send_invite(to: str, name: str, business: str, code: str, link: str) -> bool:
    """True when the mail server took the message. A mail problem never stops the invitation: the owner still has the code."""
    user, password = settings.smtp_user.strip(), settings.smtp_password.replace(" ", "")  # Gmail shows it in groups of four
    if not user or not password:
        return False
    business, name = " ".join(business.split()), " ".join(name.split())  # no line breaks in a mail header
    message = EmailMessage()
    message["From"], message["To"] = f"FieldFlow <{user}>", to
    message["Subject"] = f"{business}: FieldFlow invitation / আমন্ত্রণ"
    message.set_content(
        f"প্রিয় {name},\n"
        f"{business} আপনাকে FieldFlow-এ তাদের টেকনিশিয়ান হিসেবে যোগ করেছে। এই লিংকে গিয়ে নিজের পাসওয়ার্ড ঠিক করুন:\n"
        f"{link}\n"
        f"লিংক না খুললে ওয়েবসাইট বা অ্যাপে “টিমে যোগ দিন” চেপে এই কোড লিখুন: {code}\n\n"
        f"Hello {name},\n"
        f"{business} added you as a technician on FieldFlow. Open this link and choose your own password:\n"
        f"{link}\n"
        f"If the link does not open, choose \"Join your team\" on the website or in the app and enter this code: {code}\n\n"
        f"The link works for {settings.invite_expire_hours} hours.\n")
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT) as server:
            server.starttls(context=ssl.create_default_context())
            server.login(user, password)
            server.send_message(message)
        return True
    except (OSError, smtplib.SMTPException) as e:
        log.warning("The invitation email was not sent: %s", type(e).__name__)
        return False

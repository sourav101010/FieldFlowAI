import json
import threading
import time

import httpx
import pytest

from app import gemini
from app.config import settings
from app.routers import ai


@pytest.fixture
def google(monkeypatch):
    """Stands in for Gemini: records what is sent and gives the answers queued in .answers."""
    class Fake:
        answers: list = []
        sent: list = []
    fake = Fake()
    fake.answers, fake.sent = [], []

    def post(url, json, timeout, headers):
        fake.sent.append({"url": url, "body": json, "headers": headers})
        code, text = fake.answers.pop(0) if fake.answers else (200, "Hello")
        body = {"candidates": [{"content": {"parts": [{"text": text}]}}]} if code == 200 else {"error": {"message": text}}
        return httpx.Response(code, json=body)
    monkeypatch.setattr(settings, "gemini_api_key", "secret-key")
    ai._answers.clear()
    monkeypatch.setattr(gemini.http, "post", post)
    return fake


def ask(h, text="What does Team cost?", headers=None, **extra):
    return h.client.post("/ai/chat", json={"messages": [{"role": "user", "text": text}], **extra}, headers=headers)


def system(fake):
    return fake.sent[-1]["body"]["system_instruction"]["parts"][0]["text"]


def test_off_without_a_key(h):
    assert h.client.get("/ai/config").json() == {"enabled": False}
    assert ask(h).status_code == 503


def test_a_visitor_can_ask_and_the_real_prices_are_given(h, google):
    google.answers = [(200, "2,300 taka")]
    assert h.client.get("/ai/config").json() == {"enabled": True}
    assert ask(h).json() == {"reply": "2,300 taka"}
    text = system(google)
    assert "2,000 BDT + 15% VAT = 2,300.00" in text and "3,799 BDT" in text and "not signed in" in text
    assert google.sent[0]["headers"]["x-goog-api-key"] == "secret-key" and "secret-key" not in google.sent[0]["url"]


def test_only_their_own_jobs_and_no_private_details_are_sent(h, google):
    o = h.owner(plan="team")
    c, other = h.customer("rahima@test.com"), h.customer("karim@test.com")
    h.job(c, title="Fix my fridge", address="House 7 Banani")
    h.job(other, title="Paint the hall")
    ask(h, headers=c)
    text = system(google)
    assert "Fix my fridge" in text and "Paint the hall" not in text
    assert "rahima" not in text and "Banani" not in text
    ask(h, headers=o)
    assert "Their plan: team" in system(google) and "Fix my fridge" not in system(google)


def test_history_keeps_its_order(h, google):
    msgs = [{"role": "assistant", "text": "Hi"}, {"role": "user", "text": "a"}, {"role": "assistant", "text": "b"}, {"role": "user", "text": "c"}]
    assert h.client.post("/ai/chat", json={"messages": msgs}).status_code == 200
    assert [(t["role"], t["parts"][0]["text"]) for t in google.sent[0]["body"]["contents"]] == [("user", "a"), ("model", "b"), ("user", "c")]


def test_backup_model_and_clear_errors(h, google):
    google.answers = [(429, "quota"), (200, "from the backup")]
    assert ask(h).json()["reply"] == "from the backup"
    assert settings.gemini_fast_model in google.sent[0]["url"] and settings.gemini_model in google.sent[1]["url"]
    google.answers = [(400, "API key not valid. Please pass a valid API key.")]
    r = ask(h, "second")
    assert r.status_code == 503 and r.json()["detail"] == "Google refused the Gemini API key"
    google.answers = [(429, "quota"), (429, "quota")]
    assert "limit" in ask(h, "third").json()["detail"]


def test_the_same_question_is_answered_at_once_but_never_across_people(h, google):
    google.answers = [(200, "one"), (200, "two"), (200, "three")]
    c = h.customer("rahima@test.com")
    h.job(c, title="Fix my fridge")
    assert [ask(h).json()["reply"] for _ in range(2)] == ["one", "one"] and len(google.sent) == 1
    assert [ask(h, headers=c).json()["reply"] for _ in range(2)] == ["two", "two"]
    h.job(c, title="Fix my fan")  # the facts changed, so it is asked again
    assert ask(h, headers=c).json()["reply"] == "three"


def test_a_slow_answer_is_overtaken(h, google, monkeypatch):
    release, calls = threading.Event(), []

    def ask_google(model, body, key):
        calls.append(model)
        if len(calls) == 1:
            release.wait(20)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": f"answer {len(calls)}"}]}}]})
    monkeypatch.setattr(gemini, "_ask", ask_google)
    started = time.monotonic()
    assert ask(h).json()["reply"] == "answer 2" and time.monotonic() - started < 6
    release.set()
    assert calls == [settings.gemini_fast_model] * 2


def test_the_newest_model_is_asked_only_when_the_others_are_gone(h, google):
    google.answers = [(404, "gone"), (404, "gone"), (200, "new one")]
    assert ask(h).json()["reply"] == "new one" and gemini.NEWEST_MODEL in google.sent[-1]["url"]
    google.sent.clear()
    google.answers = [(503, "busy")] * 3
    assert "did not answer" in ask(h, "another one").json()["detail"] and len(google.sent) == 3


def test_questions_are_limited(h, google, monkeypatch):
    monkeypatch.setattr(settings, "ai_chat_max", 2)
    assert [ask(h).status_code for _ in range(3)] == [200, 200, 429]


# ---------- quote drafts ----------
DRAFT = json.dumps({"items": [{"description": "Labour", "quantity": 1, "unit_price_bdt": 500}]})


def draft(h, job, headers):
    return h.client.post(f"/ai/quote-draft/{job['id']}", json={"language": "en"}, headers=headers)


def test_draft_is_only_a_suggestion_and_counts(h, google):
    o = h.owner()
    job = h.job(o)
    google.answers = [(200, DRAFT), (200, "not json"), (200, DRAFT), (200, DRAFT)]
    assert draft(h, job, o).json()["items"][0]["unit_price_bdt"] == 500
    assert h.client.get(f"/jobs/{job['id']}/quotes", headers=o).json() == []  # nothing saved
    assert draft(h, job, o).status_code == 503  # unreadable: doesn't count
    assert h.client.get("/businesses/me", headers=o).json()["ai_quotes_used"] == 1
    assert draft(h, job, o).status_code == 200 and draft(h, job, o).status_code == 200
    r = draft(h, job, o)  # the trial has 3
    assert r.status_code == 403 and "AI quotes" in r.json()["detail"]


def test_team_plan_has_no_ai_quote_limit(h, google):
    o = h.owner(plan="team")
    job = h.job(o)
    google.answers = [(200, DRAFT)] * 6
    assert {draft(h, job, o).status_code for _ in range(6)} == {200}
    assert h.client.get("/businesses/me", headers=o).json()["ai_quotes_limit"] is None


def test_who_can_draft(h, google):
    o, rival = h.owner(plan="team"), h.owner("rival@test.com", "Rival", plan="team")
    job = h.job(o)
    tech, tid = h.technician(o)
    h.client.patch(f"/jobs/{job['id']}/assign", json={"technician_id": tid}, headers=o)
    assert draft(h, job, rival).status_code == 404
    assert draft(h, job, tech).status_code == 403
    assert draft(h, job, h.customer()).status_code == 403


def test_independent_technician_quotes_their_own_job(h, google):
    google.answers = [(200, DRAFT)]
    solo, _ = h.solo()
    c = h.customer()
    job = h.job(c)
    bid = {"price_bdt": 800}
    bid_id = h.client.put(f"/open-jobs/{job['id']}/bid", json=bid, headers=solo).json()["id"]
    assert h.client.post(f"/jobs/{job['id']}/bids/{bid_id}/accept", json={}, headers=c).status_code == 200
    items = draft(h, job, solo).json()["items"]
    q = h.client.post(f"/jobs/{job['id']}/quotes", json={"items": items, "language": "en"}, headers=solo)
    assert q.status_code == 201
    assert h.client.post(f"/quotes/{q.json()['id']}/send", headers=solo).status_code == 200
    assert h.client.post(f"/quotes/{q.json()['id']}/approve", headers=c).json()["status"] == "approved"

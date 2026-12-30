"""Talks to the Google Gemini API. The key stays on this server; the website and the app only ever call our own API."""
import json
import logging
import queue
import threading

import httpx

from .config import settings

log = logging.getLogger("fieldflow.gemini")
NEWEST_MODEL = "gemini-flash-latest"  # Google's own name for its newest one, for when both chosen models are gone
http = httpx.Client(limits=httpx.Limits(keepalive_expiry=300))  # keeps the connection open, so the next question starts sooner


class GeminiError(Exception):
    """str(e) is safe to show to people."""
    refused = False  # True: the key itself is wrong


def is_on() -> bool:
    return bool(settings.gemini_api_key.strip())


def _ask(model: str, body: dict, key: str) -> httpx.Response:
    # The key goes in a header, so it never ends up in an address or a log.
    return http.post(f"{settings.gemini_url}/models/{model}:generateContent", json=body, timeout=25,
                     headers={"x-goog-api-key": key})


def generate(system: str, turns: list[tuple[str, str]], *, schema: dict | None = None, key: str | None = None,
             fast: bool = False) -> str:
    """turns: ("user" | "model", text), oldest first. With a schema the answer is JSON text.

    Google sometimes leaves a question waiting for 10 seconds or more while the same question asked again is answered in
    one. So after a short wait the next attempt starts next to the first, and the first good answer is used."""
    key = key or settings.gemini_api_key.strip()
    if not key:
        raise GeminiError("The AI assistant is not set up")
    config: dict = {"maxOutputTokens": 4096}
    if schema:
        config["responseFormat"] = {"text": {"mimeType": "APPLICATION_JSON", "schema": schema}}
    body = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": [{"role": role, "parts": [{"text": text}]} for role, text in turns],
    }
    best, quick = (settings.gemini_model, "low"), (settings.gemini_fast_model, "minimal")
    attempts, wait = ([quick, quick, best], 2) if fast else ([best, quick], 10)
    answers: queue.Queue = queue.Queue()

    def ask(model: str, thinking: str) -> None:
        try:
            answers.put((model, _ask(model, {**body, "generationConfig": {**config, "thinkingConfig": {"thinkingLevel": thinking}}}, key)))
        except Exception as e:  # without an entry in the queue the person would wait for nothing
            answers.put((model, e))

    waiting, failed = 0, {}  # failed: model -> last status, 0 when there was no answer at all
    problem = "The AI assistant did not answer. Try again in a moment."
    while attempts or waiting:
        while attempts and failed.get(attempts[0][0]) in (404, 429):
            attempts.pop(0)  # asking the same model again won't help
        if attempts:
            threading.Thread(target=ask, args=attempts.pop(0), daemon=True).start()
            waiting += 1
        elif not waiting:
            break
        try:
            model, res = answers.get(timeout=wait if attempts else None)
        except queue.Empty:
            continue  # slow: start the next one too
        waiting -= 1
        if isinstance(res, Exception):
            failed[model] = 0
            log.warning("Gemini %s: %s", model, type(res).__name__)
            continue
        if res.status_code == 200:
            text = _text_of(res)
            if text:
                return text
            failed[model] = 200
            log.warning("Gemini %s gave an empty answer", model)
            continue
        failed[model] = res.status_code
        log.warning("Gemini %s answered %s: %s", model, res.status_code, res.text[:300])
        if res.status_code in (401, 403) or res.status_code == 400 and "API key" in res.text:
            refused = GeminiError("Google refused the Gemini API key")
            refused.refused = True
            raise refused
        if res.status_code == 429:
            problem = "The AI assistant has reached Google's limit for now. Try again later."
        if not attempts and not waiting and set(failed.values()) == {404} and NEWEST_MODEL not in failed:
            attempts.append((NEWEST_MODEL, "low"))
    raise GeminiError(problem)


def try_key(key: str) -> str | None:
    """Asks one short question. None when it works, otherwise what is wrong; raises when Google refuses the key."""
    try:
        generate("Answer with the word OK.", [("user", "Are you there?")], key=key, fast=True)
    except GeminiError as e:
        if e.refused:
            raise
        return str(e)
    return None


def _text_of(res: httpx.Response) -> str:
    try:
        parts = res.json()["candidates"][0]["content"]["parts"]
        return "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
    except (json.JSONDecodeError, KeyError, IndexError, TypeError):
        return ""  # for example when Google's safety filter stopped the answer

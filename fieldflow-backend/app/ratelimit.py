"""Simple in-memory login throttle (per client IP + email).

Good enough for a single API process. For several instances, back this with Redis.
"""
import threading
import time

from fastapi import HTTPException, status

from .config import settings


class LoginLimiter:
    def __init__(self, most: int | None = None) -> None:
        self._most = most
        self._fails: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> list[float]:
        window = settings.login_window_seconds
        fails = [t for t in self._fails.get(key, []) if now - t < window]
        if fails:
            self._fails[key] = fails
        else:
            self._fails.pop(key, None)
        return fails

    def check(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            fails = self._prune(key, now)
            if len(fails) >= (self._most or settings.login_max_attempts):
                retry = int(settings.login_window_seconds - (now - fails[0])) + 1
                raise HTTPException(
                    status.HTTP_429_TOO_MANY_REQUESTS,
                    "Too many failed logins. Try again later.",
                    headers={"Retry-After": str(retry)},
                )

    def fail(self, key: str) -> None:
        with self._lock:
            self._fails.setdefault(key, []).append(time.monotonic())

    def clear(self, key: str) -> None:
        with self._lock:
            self._fails.pop(key, None)

    def reset_all(self) -> None:
        with self._lock:
            self._fails.clear()


class UseLimiter:
    """At most `most` uses per person within `seconds`."""

    def __init__(self) -> None:
        self._uses: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def use(self, key: str, most: int, seconds: int, message: str = "Too many questions. Try again in a few minutes.") -> None:
        now = time.monotonic()
        with self._lock:
            if len(self._uses) > 10_000:  # forget people who left
                self._uses = {k: v for k, v in self._uses.items() if now - v[-1] < seconds}
            recent = [t for t in self._uses.get(key, []) if now - t < seconds]
            if len(recent) >= most:
                raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, message,
                                    headers={"Retry-After": str(int(seconds - (now - recent[0])) + 1)})
            self._uses[key] = [*recent, now]

    def reset_all(self) -> None:
        with self._lock:
            self._uses.clear()


login_limiter = LoginLimiter()
code_limiter = LoginLimiter(most=20)  # wrong invitation codes from one address
ai_limiter = UseLimiter()
map_limiter = UseLimiter()

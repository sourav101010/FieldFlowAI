"""Changes settings in the backend's .env file, for keys that are typed in on the website, in the app or in a script."""
import re
import shutil
from pathlib import Path

ENV = Path(__file__).resolve().parents[1] / ".env"
CLIENT_ID = re.compile(r"\d+-[a-z0-9]+\.apps\.googleusercontent\.com")


def client_id_problem(text: str) -> str | None:
    """What is wrong with the pasted text, or None when it is a Client ID."""
    if CLIENT_ID.fullmatch(text):
        return None
    if text.startswith("GOCSPX-"):
        return "That is the client secret. FieldFlow doesn't need it. Copy the Client ID instead."
    return "A Client ID looks like 1234567890-abc123.apps.googleusercontent.com. Copy the one of the Web application."


def save(values: dict[str, str], env: Path | None = None) -> None:
    """Changes only the lines of these settings; every other line stays as it is."""
    env = env or ENV
    if not env.exists() and env.with_name(".env.example").exists():
        shutil.copy(env.with_name(".env.example"), env)
    lines = env.read_text(encoding="utf-8-sig").splitlines() if env.exists() else []
    kept = [line for line in lines if line.split("=", 1)[0].strip() not in values]
    env.write_text("\n".join([*kept, *(f"{name}={value}" for name, value in values.items())]) + "\n", encoding="utf-8")

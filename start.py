"""Starts all of FieldFlow with one command: the database, the backend and the website.

    py -3.12 start.py        (or double-click start.cmd)

Can be run again at any time: what is already installed is skipped. Ctrl+C stops the backend and the website.
"""
import hashlib
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND, WEB = ROOT / "fieldflow-backend", ROOT / "fieldflow-web"
WINDOWS = os.name == "nt"
VENV = BACKEND / ".venv"
PYTHON = VENV / ("Scripts/python.exe" if WINDOWS else "bin/python")
API, SITE = "http://127.0.0.1:8000", "http://localhost:5173"
DOCKER_DESKTOP = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Docker/Docker/Docker Desktop.exe"


def say(text: str) -> None:
    print(f"\n>> {text}", flush=True)


def stop(text: str) -> None:
    sys.exit(f"\n!! {text}\n   After that, run start again.")


def run(*command, cwd: Path = BACKEND, problem: str, show: bool = True) -> None:
    if subprocess.run([str(c) for c in command], cwd=cwd, stdout=None if show else subprocess.DEVNULL).returncode:
        stop(problem)


def quiet(*command, cwd: Path = BACKEND) -> bool:
    try:
        return subprocess.run([str(c) for c in command], cwd=cwd, capture_output=True, timeout=60).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def open_port(port: int) -> bool:
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", port)) == 0


def get(address: str) -> str:
    """The page's text, or "" when nothing answers."""
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(address, timeout=4) as r:
            return r.read(200_000).decode("utf-8", "replace")
    except (OSError, ValueError):
        return ""


def wait_for(check, seconds: int, alive=lambda: True) -> bool:
    end = time.monotonic() + seconds
    while time.monotonic() < end and alive():
        if check():
            return True
        time.sleep(1)
    return False


# ---------- before starting ----------
def owners_of(port: int) -> set[str]:
    """The numbers of the programs that listen on this port."""
    if WINDOWS:
        out = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True, text=True, errors="replace").stdout
        return listeners(out, port)
    if not shutil.which("lsof"):
        return set()
    return set(subprocess.run(["lsof", "-ti", f"tcp:{port}", "-sTCP:LISTEN"], capture_output=True, text=True).stdout.split())


def listeners(netstat: str, port: int) -> set[str]:
    # The word LISTENING is translated on some Windows versions, so the foreign address 0.0.0.0:0 is used instead.
    rows = [line.split() for line in netstat.splitlines()]
    return {r[-1] for r in rows if len(r) >= 5 and r[1].endswith(f":{port}") and r[2] in ("0.0.0.0:0", "[::]:0") and r[-1] != "0"}


def free_port(port: int, is_ours: bool, name: str) -> None:
    """Closes an older FieldFlow that still runs on this port. Any other program is left alone."""
    if not open_port(port):
        return
    if is_ours:
        say(f"An older FieldFlow {name} is still running. Closing it.")
        for pid in owners_of(port):
            quiet(*(["taskkill", "/PID", pid, "/T", "/F"] if WINDOWS else ["kill", pid]), cwd=ROOT)
        if wait_for(lambda: not open_port(port), 10):
            return
    stop(f"Another program uses port {port}, which the {name} needs. Close the other terminals (or restart the PC).")


def close_older() -> None:
    free_port(5173, "FieldFlow" in get(SITE), "website")  # first: when it stops, an older start.py stops its backend too
    time.sleep(1)
    free_port(8000, "FieldFlow" in get(f"{API}/openapi.json"), "backend")


def version_of(folder: Path) -> tuple[int, ...]:
    return tuple(int(n) for n in re.findall(r"\d+", folder.name))


def keep_settings() -> None:
    """The first time, take the settings (with the keys) of the newest earlier FieldFlow next to this one."""
    env = BACKEND / ".env"
    if env.exists():
        return
    near = {p for base in (ROOT.parent, ROOT.parent.parent) for p in base.glob("fieldflow-full*") if ROOT.parent != p}
    for folder in sorted(near, key=version_of, reverse=True):
        for old in (folder / "fieldflow/fieldflow-backend/.env", folder / "fieldflow-backend/.env"):
            if old.is_file():
                shutil.copy(old, env)
                return say(f"Settings and keys taken from {folder.name}")
    shutil.copy(BACKEND / ".env.example", env)
    say("New settings file made: fieldflow-backend/.env")


def start_database() -> None:
    if open_port(5432):
        return say("Database is running")
    if not shutil.which("docker"):
        stop("Docker Desktop is not installed. Get it from https://www.docker.com/products/docker-desktop/")
    if not quiet("docker", "info"):
        if WINDOWS and DOCKER_DESKTOP.exists():
            say("Opening Docker Desktop. This can take a few minutes.")
            subprocess.Popen([str(DOCKER_DESKTOP)])
        else:
            say("Waiting for Docker. Please open Docker Desktop.")
        if not wait_for(lambda: quiet("docker", "info"), 300):
            stop("Docker Desktop did not start. Open it yourself and wait until it says it is running.")
    say("Starting the database")
    run("docker", "compose", "up", "-d", problem="The database did not start. Read the red lines above.")
    if not wait_for(lambda: quiet("docker", "compose", "exec", "-T", "db", "pg_isready", "-U", "fieldflow"), 90):
        stop("The database does not answer. Restart Docker Desktop.")
    time.sleep(2)  # the first time PostgreSQL restarts itself once after setting up


def changed(files: list[Path], mark: Path) -> str | None:
    """A fingerprint of these files when they differ from what was installed last time."""
    now = hashlib.sha256(b"".join(f.read_bytes() for f in files)).hexdigest()
    return None if mark.exists() and mark.read_text() == now else now


def install_backend() -> None:
    if not PYTHON.exists():
        say("Preparing Python (first time only)")
        run(sys.executable, "-m", "venv", VENV, problem="Python could not make its folder. Install Python 3.12 from python.org.")
    mark = VENV / "installed.txt"
    if new := changed([BACKEND / "requirements.txt"], mark):
        say("Installing the backend's packages (first time only)")
        run(PYTHON, "-m", "pip", "install", "-q", "--disable-pip-version-check", "-r", "requirements.txt",
            problem="The packages were not installed. Check the internet.")
        mark.write_text(new)


def install_website(npm: str) -> None:
    mark = WEB / "node_modules" / "installed.txt"
    if new := changed([WEB / "package-lock.json"], mark):
        say("Installing the website's packages (first time only)")
        run(npm, "install", "--no-audit", "--no-fund", cwd=WEB, problem="npm install failed. Check the internet, and that Node.js 22 or newer is installed.")
        mark.write_text(new)


# ---------- running ----------
def launch(command: list, cwd: Path) -> subprocess.Popen:
    return subprocess.Popen([str(c) for c in command], cwd=cwd)


def end(process: subprocess.Popen) -> None:
    if process.poll() is None:
        if WINDOWS:  # npm starts more programs, so close the whole family
            quiet("taskkill", "/PID", str(process.pid), "/T", "/F", cwd=ROOT)
        else:
            process.terminate()
        try:
            process.wait(10)
        except subprocess.TimeoutExpired:
            process.kill()


def on_or_off(path: str, key: str) -> str:
    try:
        return "on" if json.loads(get(API + path))[key] else 'OFF. Sign in as admin@example.com and open "Google, AI and payment"'
    except (ValueError, KeyError):
        return "unknown"


def main() -> None:
    if not (3, 10) <= sys.version_info[:2] <= (3, 13):
        stop(f"This is Python {sys.version_info[0]}.{sys.version_info[1]}. Use 3.12:  py -3.12 start.py")
    npm = shutil.which("npm")
    if not npm:
        stop("Node.js is not installed. Get version 22 LTS from https://nodejs.org and open a new terminal.")
    close_older()
    keep_settings()
    start_database()
    install_backend()
    install_website(npm)
    say("Updating the database")
    run(PYTHON, "-m", "alembic", "upgrade", "head", problem="The database could not be updated. Copy the last lines above and send them.")

    backend_command = [PYTHON, "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--log-level", "warning"]
    say("Starting the backend and the website")
    backend, web = launch(backend_command, BACKEND), launch([npm, "start"], WEB)
    demo = subprocess.Popen([str(PYTHON), "-m", "app.scripts.create_demo_users"], cwd=BACKEND, stdout=subprocess.DEVNULL)
    try:
        if not wait_for(lambda: '"ok"' in get(f"{API}/health"), 90, lambda: backend.poll() is None):
            stop("The backend did not start. Copy the last lines above and send them.")
        if not wait_for(lambda: "FieldFlow" in get(SITE), 120, lambda: web.poll() is None):
            stop("The website did not start. Copy the last lines above and send them.")
        if demo.wait(120):
            say("The demo accounts could not be made. Everything else works. Copy the last lines above and send them.")
        print(f"""
============================================================
  FieldFlow is running.   Website: {SITE}
  Google sign-in: {on_or_off('/auth/google/config', 'client_id')}
  AI assistant:   {on_or_off('/ai/config', 'enabled')}
  Keep this window open. Ctrl+C stops FieldFlow.
============================================================
""", flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(SITE)
        restarts = 0
        while web.poll() is None:
            time.sleep(1)
            if backend.poll() is not None:
                restarts += 1
                if restarts > 5:
                    stop("The backend keeps stopping. Copy the last lines above and send them.")
                say("The backend stopped. Starting it again.")
                backend = launch(backend_command, BACKEND)
                time.sleep(3)
        stop("The website stopped.")
    except KeyboardInterrupt:
        say("Stopping FieldFlow")
    finally:
        end(web)
        end(backend)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("\nStopped.")

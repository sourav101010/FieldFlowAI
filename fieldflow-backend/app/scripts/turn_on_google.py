"""Turn on "Continue with Google" for the website and the app.

Usage:  python -m app.scripts.turn_on_google
Opens Google's pages, asks for the Client ID and writes it in .env. Restart the backend afterwards.
Easier: sign in as an admin and open "Google, AI and payment" on the website or in the app; that needs no restart.
"""
import sys
import webbrowser

from ..envfile import ENV, client_id_problem, save

OVERVIEW = "https://console.cloud.google.com/auth/overview"
CLIENTS = "https://console.cloud.google.com/auth/clients"
STEPS = f"""
1. {OVERVIEW}
   Make a project named FieldFlow if you have none. Press "Get started": app name FieldFlow, your email, audience External.
   Then open Audience, and under Test users add every Gmail address that will sign in.
2. {CLIENTS}
   Create client > Web application. Under "Authorised JavaScript origins" add both of these, then press Create:
       http://localhost
       http://localhost:5173
3. For the phone app: Create client > Android, in the same project:
       Package name   com.fieldflow.mobile
       SHA-1          5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25
"""


def main() -> None:
    print(STEPS)
    for page in (OVERVIEW, CLIENTS):
        webbrowser.open(page)
    while True:
        try:
            text = input("Paste the Web application's Client ID here and press Enter: ").strip().strip("'\"")
        except (EOFError, KeyboardInterrupt):
            sys.exit("\nNothing was changed.")
        wrong = client_id_problem(text)
        if not wrong:
            break
        print(wrong)
    save({"GOOGLE_CLIENT_ID": text})
    print(f"Saved in {ENV}\nNow start the backend again (Ctrl+C first if it is running). The Google button then works on the website and in the app.")


if __name__ == "__main__":
    main()

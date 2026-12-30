# FieldFlow mobile app

The Android app (the same code also runs on iPhone). It has the same pages, rules and languages as the website, and it
talks to the same backend, so both use one PostgreSQL database.

```
phone app  ─┐
            ├─>  fieldflow-backend (port 8000)  ─>  PostgreSQL
website    ─┘
```

Built with Expo SDK 58, React Native and TypeScript.

## Run it on your Android phone

You need: Node.js 22.13 or newer on the computer, and the phone and the computer on the **same Wi-Fi**.

1. Install **Expo Go** from the Play Store on the phone.
2. **Terminal 1, backend.** Docker Desktop must be running.

   ```
   cd fieldflow-backend
   docker compose up -d
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0
   ```

   `--host 0.0.0.0` is new. Without it only the computer itself can reach the backend, not the phone.
   If Windows Firewall asks about Python, press **Allow**.
3. **Terminal 2, mobile app.** `npm install` is only needed the first time.

   ```
   cd fieldflow-mobile
   npm install
   npx expo start
   ```

   If Windows Firewall asks about Node.js, press **Allow**.
4. Open Expo Go, tap **Scan QR code** and scan the code in Terminal 2.

The app finds the computer by itself. Sign in with an account from the website, for example `customer@example.com` /
`fieldflow123` if you created the demo accounts.

The website can stay open at the same time (`cd fieldflow-web`, `npm run dev`). A job posted on the phone shows up there,
and the other way round. Lists refresh every 20 seconds, or when you pull them down.

## If something goes wrong

| You see | Do this |
|---|---|
| "Can't reach the backend" | On the phone's browser open `http://YOUR-PC-ADDRESS:8000/health`. It should say `ok`. If not, the backend isn't running with `--host 0.0.0.0`, the phone is on another Wi-Fi, or the firewall blocks it |
| The QR code opens nothing, or the phone can't connect | Allow the two ports: open PowerShell **as administrator** and run the line below the table |
| Expo Go says the project uses another SDK version | The Play Store has a newer Expo Go. Connect the phone by USB with USB debugging on and run `npx expo start --android`, which installs the matching one |
| The computer got a new address | Sign-in page or More > Computer address. Find the address with `ipconfig` (IPv4 Address) |
| University or office Wi-Fi | It often keeps devices apart. Turn on the phone's hotspot and connect the computer to it |

```
New-NetFirewallRule -DisplayName "FieldFlow" -Direction Inbound -Protocol TCP -LocalPort 8000,8081 -RemoteAddress LocalSubnet -Action Allow
```

## Google sign-in and the AI assistant

Both are switched on in the backend, see the `README.md` one folder up. The app holds no key: it asks the backend for the
Google client ID and sends questions through the backend. Google sign-in is native code, so it works in the APK and not in Expo Go.

## What is different from the website

- The bell shows new notifications while the app is open. There is no push to a closed app.
- Owners add technicians with name, email and phone. The technician opens the emailed link, or types the **code** from it in the app.
- Owners give customers their **business number**. Customers type it (or paste the website's request link) when they request a job.
- Photos can also be taken with the camera.
- The admin confirms a plan change with a second tap.
- Online payment opens SSLCommerz in the phone's browser. Close it when done and the app checks the payment itself.
  The last page may not open, because it leads to the website on the computer. That doesn't affect the payment.

## Where things are

| | |
|---|---|
| `App.tsx`, `src/Navigation.tsx` | Start of the app, tabs for each role |
| `src/screens/` | One file per page |
| `src/api.ts` | Every request to the backend |
| `src/server.ts` | How the app finds the backend |
| `src/google.tsx` | Google sign-in |
| `src/screens/Welcome.tsx`, `src/screens/Assistant.tsx` | First page, AI assistant |
| `src/notifications.tsx` | The bell and the message that drops in |
| `src/i18n.tsx` | All text, Bangla and English |
| `src/ui.tsx`, `src/theme.ts` | Buttons, fields, colours |

The photos in `assets/photos` are from Unsplash. The photographers are named in `fieldflow-web/public/photos/CREDITS.md`.

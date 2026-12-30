# FieldFlow: run it in VS Code (Windows)

- `fieldflow-backend`: the API and the PostgreSQL database
- `fieldflow-web`: the website
- `fieldflow-mobile`: the Android app, on the same backend and database

## Install once

1. Docker Desktop
2. Python 3.12. Python 3.14 does not work: one of the backend's packages has no Windows version for it
3. Node.js 22 LTS or newer (22.13 at least), from https://nodejs.org

Open this `fieldflow` folder in VS Code (File > Open Folder).

## First time

**The short way.** Open **Terminal > New Terminal** in this folder and run one line (or double-click `start.cmd`):

```
py -3.12 start.py
```

It opens Docker Desktop, takes over the `.env` of your earlier FieldFlow folder, installs what is missing, updates the database, makes
the demo accounts and starts the backend and the website. Later you start FieldFlow with the same line. Ctrl+C stops it.
The first time takes some minutes.

**Google sign-in and the AI** need keys from your own Google account. Sign in as `admin@example.com`, open **Google, AI and payment** and follow
the steps there. They work at once, on the website and in the app.

### The same by hand

Start Docker Desktop. Open **Terminal > New Terminal** and run these one at a time.

If PowerShell says running scripts is disabled, run `Set-ExecutionPolicy -Scope Process RemoteSigned` and repeat the line.

**Terminal 1: database and backend**

```
cd fieldflow-backend
copy .env.example .env
docker compose up -d
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m app.scripts.create_admin admin@example.com "Admin"
uvicorn app.main:app
```

The `create_admin` line asks you to choose a password. You can use your own email there.
Leave this terminal running.

**Terminal 2: website** (press + in the terminal panel)

```
cd fieldflow-web
npm install
npm start
```

Open http://localhost:5173.

**Demo accounts (optional).** To get one account per role, run this in the backend folder with `.venv` active:

```
python -m app.scripts.create_demo_users
```

The owners and the independent technicians start with a paid plan for 30 days, so all of them can bid.

It creates these accounts, all with the password `fieldflow123`:

| Role | Accounts |
|---|---|
| Admin | `admin@example.com`, `admin2@example.com`, `admin3@example.com`, `admin4@example.com` |
| Customer | `customer@example.com`, `customer2@example.com`, `customer3@example.com`, `customer4@example.com` |
| Solo technician, under nobody | `solotechnician@example.com`, `solotechnician2@example.com`, `solotechnician3@example.com`, `solotechnician4@example.com` |

| Team owner (5 technicians each) | Technicians under them |
|---|---|
| `teamowner@example.com` | `teamworker1@example.com` to `teamworker5@example.com` |
| `teamowner2@example.com` | `teamworker6@example.com` to `teamworker10@example.com` |
| `teamowner3@example.com` | `teamworker11@example.com` to `teamworker15@example.com` |
| `teamowner4@example.com` | `teamworker16@example.com` to `teamworker20@example.com` |

| Business owner (10 technicians each) | Technicians under them |
|---|---|
| `business@example.com` | `businessworker1@example.com` to `businessworker10@example.com` |
| `business2@example.com` | `businessworker11@example.com` to `businessworker20@example.com` |
| `business3@example.com` | `businessworker21@example.com` to `businessworker30@example.com` |
| `business4@example.com` | `businessworker31@example.com` to `businessworker40@example.com` |

These companies are full. To try adding a technician, remove one first or sign up as a new Team or Business.

You can run it again: an account that already exists keeps its jobs and bids, and gets the password above. Older demo emails such as `owner@example.com` are renamed to the ones above. For local testing only.

## Mobile app

Do the steps above first. Then start the backend so that your phone can reach it:

```
uvicorn app.main:app --host 0.0.0.0
```

For Expo Go, in a new terminal:

```
cd fieldflow-mobile
npm install
npx expo start
```

Easiest: copy `FieldFlow.apk` to the phone and install it. Then type the computer's address once (run `ipconfig`, IPv4 Address).

Without the APK: install **Expo Go** from the Play Store, keep the phone on the same Wi-Fi as the computer, and scan the QR code with it.
More help is in `fieldflow-mobile/README.md`.

## Every day after that

Start Docker Desktop, then:

- Terminal 1: `cd fieldflow-backend`, `docker compose up -d`, `.venv\Scripts\activate`, `uvicorn app.main:app`
- Terminal 2: `cd fieldflow-web`, `npm start`

`npm start` serves the finished site and is the fast way. If you change the website's code, use `npm run dev` instead: it shows changes at
once but loads slower. If you change the backend's code, add `--reload` to the `uvicorn` line.

## Updating from an earlier version

1. In the backend terminal press Ctrl+C to stop the backend.
2. Extract the new zip over the old `fieldflow` folder and choose "Replace the files".
3. In the backend terminal, with `.venv` active: `pip install -r requirements.txt`, `alembic upgrade head`, then `uvicorn app.main:app`.
4. In `fieldflow-web`: `npm install`, then `npm start`.

Your accounts, jobs, bids and payments are kept, and so is your `.env`. `alembic upgrade head` is needed: it lets bids go without a time, adds the choice for owners to work as technicians, the name and phone number of an invited technician, the location of a job, the Team and Business difference (accounts on the Team plan become Teams), the table that counts AI quotes, and
for older versions the notifications table and the "cancelled" status. (Coming from version 4 or older, it also puts existing businesses on the Team plan for 30 days.)
On the phone, install the new `FieldFlow.apk` over the old one.

## Try the whole flow

Use a different browser profile or a private window for each person, because one browser holds one sign-in.
The demo accounts have everyone you need.

1. **Customer:** Request a job, choose the type of work and the location (any district, upazila, union or city area of Bangladesh), add photos and set a budget. The map icon in the address field finds the address by GPS and lets you move the pin.
2. **teamworker1** and **solotechnician:** Open jobs shows the request. "Change" next to the location shows only jobs in or around one place. Ignore it, or bid with a price. The customer's date and time shows before bidding. Fill in My profile too. Everyone can add a profile picture under My account (click your name at the top).
3. **Business** and **businessworker1:** when businessworker1 bids, the business owner gets a notification and approves it. The owner finds every bid under **Technicians Bids**. Only then can the customer see it, and when the customer accepts, the job is businessworker1's, on the customer's date and time. Bids from **Solo** and from a Team's technicians need no approval. Owners can also bid themselves from Open jobs.
4. **Customer:** open the job, look at the technicians' profiles, then accept or decline each price. Add a note if needed.
5. **The chosen technician:** the job is now in My jobs with the note. Set off, check in, start and finish.
6. **Customer:** pay online, or press "I paid in cash". The technician or owner then confirms they received it, and both sides see the job as paid. Then rate the technician when the job is completed.
7. **Owner:** Team bids shows the company's bids; "All jobs" on Overview shows the jobs they won.
8. **Everyone:** the bell at the top shows what changed. It looks every 8 seconds while the website or app is open. On the website, "Alert me outside this tab too" on the notifications page also shows them on the computer while another tab is in front.
9. **Customer:** open a job and press "Cancel this job", up to when the technician starts the work. "Delete this request" removes one that no technician has taken yet.
10. **Admin:** see users and payments, and turn plans on under Businesses.

An owner can also add a job. The company's technicians are told and can take it without bidding, or the owner assigns one. An owner can also give customers the request link from Overview.
Requests made through that link go only to that owner's technicians.

11. **Owner:** on a job press "Draft with AI", correct the lines, save and send the quote. **Anyone:** press "Ask AI".

| Plan | Taka / month | Technicians | Jobs / month | AI quotes / month | Dashboard |
|---|---|---|---|---|---|
| Customer | 0 | | no limit | | |
| Free (trial) | 0 | 1 user | 1 in total | 3 in total | no |
| Solo | 500 + VAT | 1 | 40 | 30 | no |
| Team | 2,000 + VAT | 5 | 200 | unlimited | yes |
| Business | 3,799 + VAT | 10 | 400 | unlimited | yes |

## The four kinds of account

| Sign up as | What it gets |
|---|---|
| Customer | Requests jobs, compares bids, pays, rates |
| Solo technician | Bids alone, straight to the customer |
| Team | The person who buys the plan is the owner, with up to 5 technicians. Each one bids without the owner's approval |
| Business owner | The owner, with up to 10 technicians. The owner is told about each bid and approves it |

An owner can also work as a technician, or not. On the Team / Technicians page, "I also work as a technician" turns it on and off. While it is on,
the owner can bid, take and be given jobs, and has My jobs and My profile. The owner then uses one of the 5 or 10 places. If all are taken,
turning it on asks which technician to deactivate (they can't sign in meanwhile), and turning it off asks whom to activate again.

A Team or Business has room for 1 technician until its plan is on. To turn a plan on without paying: sign in as admin, open Businesses and choose the plan.
Choosing the Team plan makes the account a Team; choosing Business makes it a Business.

Technicians are added on the Team / Technicians page with name, email and phone number. The technician gets a link by email, opens it and
chooses their own password. The link works once, for 72 hours. "Send again" makes a new one.

Everyone needs a Bangladeshi mobile number. Accounts made before version 0.10 are asked for it at the next sign-in.
Once a bid is accepted, the customer, the technician and the owner see each other's numbers on the job page with a **Call** button.
The demo accounts have numbers that start with 012, which no operator uses. Change yours by pressing your name at the top.

New accounts start on Free: they can look at open jobs but not bid. Technicians in a company are covered by its plan.
VAT is 15%. `VAT_PERCENT` in `fieldflow-backend/.env` changes it.

## The map

The map icon next to an address opens a map from OpenStreetMap, free and without a key. The browser or phone gives the GPS point, and the backend asks
OpenStreetMap's Nominatim service for the address. The point is not stored. It needs internet; without it only the district is filled in, or you type the address.
In a browser on another device over Wi-Fi (http://192.168...) GPS is blocked by the browser: move the map by hand, or use the app.
For a public website with many users, set `GEOCODE_URL` and `MAP_TILES_URL` in `.env` to a paid or own service.

## Turn on Google sign-in

FieldFlow's own Client ID (Web application) is already in the project, in `fieldflow-backend/app/config.py`, and the website and
the app both get it from the backend. What is left is in the Google account that owns it: the two origins of step 3, the test users of
step 2 and the Android client of step 5.

To use another Client ID: sign in as an admin and open **Google, AI and payment**. Or in the backend folder this command opens Google's pages, shows what to type there and writes your Client ID in `.env`:

```
.\.venv\Scripts\python.exe -m app.scripts.turn_on_google
```

The same by hand:

You make two "clients" in your own Google account: one for the website and backend, one for the Android app.

1. Open https://console.cloud.google.com and create a project named FieldFlow (or choose one you have).
2. Open https://console.cloud.google.com/auth/overview and press **Get started**. App name `FieldFlow`, your email, audience **External**.
   Then open **Audience** and add under **Test users** every Gmail address that you will sign in with.
3. Open **Clients > Create client**, type **Web application**. Under **Authorised JavaScript origins** add both
   `http://localhost` and `http://localhost:5173`. Press Create and copy the **Client ID** (it ends in `.apps.googleusercontent.com`).
4. Open `fieldflow-backend/.env` and put it on this line (add the line if it isn't there):

   ```
   GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
   ```
5. For the phone app: **Clients > Create client** again, in the same project, type **Android**:

   | | |
   |---|---|
   | Package name | `com.fieldflow.mobile` |
   | SHA-1 certificate fingerprint | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` |

   Nothing from this one is copied anywhere. Google only needs to know the app.
6. Stop the backend with Ctrl+C and start it again. The website and the app show **Continue with Google**.

Google can take some minutes to accept a new client. In the app, Google sign-in works in the APK, not in Expo Go.
The fingerprint belongs to the shared test key that signs `FieldFlow.apk`. For the Play Store, sign with your own key and register that one.

## Send technicians their link by email automatically (Gmail)

Without this, "Open an email to send" on the same page opens your own mail with the link already written.

1. Your Google account needs 2-Step Verification. Then open https://myaccount.google.com/apppasswords and make an app password named FieldFlow.
2. Open `fieldflow-backend/.env` and add these two lines (the app password, not your normal one):

   ```
   SMTP_USER=your_address@gmail.com
   SMTP_PASSWORD=the_16_letter_app_password
   ```
3. Stop the backend with Ctrl+C and start it again.

The app password is a secret. It stays in `.env` on your computer.

The link contains this computer's Wi-Fi address, so it opens on this computer and on phones on the same Wi-Fi while the website is running.
If Windows asks, let Node.js use private networks. When the website is on the internet, set `WEB_URL` in `.env` to its address.

## Turn on the AI assistant (Google Gemini)

Until this is done, the assistant says it isn't set up. Easiest: sign in as an admin, open **Google, AI and payment**, paste the key and press Save. By hand:

1. Open https://aistudio.google.com/apikey, sign in and press **Create API key**. Copy the key.
2. Open `fieldflow-backend/.env` and put it on this line (add the line if it isn't there):

   ```
   GEMINI_API_KEY=your_key
   ```
3. Stop the backend with Ctrl+C and start it again.

The key is a secret. It stays in `.env` on your computer. Don't put it in the website, the app, a chat or GitHub.
On Google's free tier there is a limit on questions per minute and per day, and Google may use what is sent to improve its
products. The assistant sends the conversation, the person's role and plan, and the title, type, status, price and time of their latest jobs. It never
sends names, phone numbers, emails or addresses by itself.

What the assistant knows about the project is in `fieldflow-backend/app/knowledge.md`. Edit that file to teach it more, then restart the backend.

## Online payment (bKash, Nagad, DBBL, Visa, Mastercard)

**Works at once, for practice.** While there is no SSLCommerz store, "Pay online" opens FieldFlow's own practice page. It says that no
real money is taken and never asks for a number, PIN or card. Pressing Pay there turns the plan on or marks the job paid, so every
step can be tried and shown. The practice page is gone in production and as soon as there is a store. "TEST" stands before the method.

**With SSLCommerz's own pages:**

1. Register a free test store at https://developer.sslcommerz.com/registration/. Their email has a Store ID and a Store password.
2. Sign in as an admin, open **Google, AI and payment**, type both and press Save. It is checked with SSLCommerz and works at once.
   (By hand: `SSLCOMMERZ_STORE_ID=` and `SSLCOMMERZ_STORE_PASSWORD=` in `fieldflow-backend/.env`, then restart.)

A test store moves no real money. Real payments need an approved SSLCommerz merchant account; type its ID and password on the same page and
tick "live store". The password is a secret and stays in `.env`.

**Who gets the money:** a payment for a job is recorded for the technician, Team or Business that did the work, and they see the total under
Payments. SSLCommerz pays the money into the one store of FieldFlow; handing it over to them happens outside the app.

## If something goes wrong

| You see | Do this |
|---|---|
| "Can't reach the backend" on the website | Terminal 1 must be running, and http://localhost:8000/docs must open |
| `port 5432 is already allocated` | Another PostgreSQL is using the port. Stop it, then run `docker compose up -d` again |
| `Port 5173 is already in use` | The website is already running in another terminal |
| Google says `origin_mismatch` or "origin is not allowed" | Add `http://localhost` and `http://localhost:5173` to the Web client. Open the site as `localhost`, not `127.0.0.1` |
| Google says access is blocked | Add that Gmail address under Audience > Test users |
| The app says "Google doesn't know this app yet" | The Android client is missing, or its package name or SHA-1 differs, or it is in another project |
| "Google refused the Gemini API key" | Copy the key again from AI Studio, without spaces, and restart the backend |
| Location check-in is refused | Allow location for the site in the browser |

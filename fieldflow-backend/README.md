# FieldFlow AI – Backend

FastAPI + PostgreSQL backend for a Bangla-first field-service platform
(owners, technicians, customers, admins).

**Version 0.7.0** adds the AI assistant and AI quote drafts (Google Gemini), the new plan prices and limits with VAT, a company
dashboard, and Google sign-in for the mobile app.

**Version 0.9.0** adds the location of a job (`app/locations.json`: every district, upazila and union, and city areas; source and
licence in `locations.LICENSE.txt`), its search, and a location filter for open jobs.

**Version 0.8.0** adds Team accounts (technicians bid without approval) next to Business accounts (the owner approves), technicians added by
hand or by an emailed code, company jobs that technicians take without bidding, and notifications for all of this, new jobs, quotes, ratings and plans.

**Version 0.6.0** adds notifications and cancelling a request.

**Version 0.5.1** lets the customer say they paid in cash, which the technician or owner then confirms, and adds demo accounts.

**Version 0.5.0** adds subscription plans with prices and expiry, independent technicians, owner approval of bids,
and payments through SSLCommerz or in cash.

**Version 0.4.0** adds a customer budget, declining a bid, technician profiles with certificate photos, and ratings.

**Version 0.3.0** adds open job requests with categories and photos, and technician bids with price and time.

**Version 0.2.0 (Sprint 2)** adds jobs, assignment, status tracking, GPS check-ins,
quotes with approval, technician invitations, plan limits, an admin API, Alembic
migrations, login throttling and CI, on top of the Sprint 1 auth foundation.

## Run

```bash
cp .env.example .env
docker compose up -d                                  # PostgreSQL
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head                                  # create / update the tables
ADMIN_PASSWORD='choose-a-password' python -m app.scripts.create_admin you@yourdomain.com "Your Name"
uvicorn app.main:app --reload
```

Open <http://localhost:8000/docs> for the interactive API docs (NFR6).
After pulling new code, run `alembic upgrade head` again.

## Where the requirements live

User stories (US#), requirements (FR#/NFR#), the product backlog and the sprint plans are in
`docs/PROJECT_DOCUMENTATION.md`, sections 5–9 and 16. Section 17 maps every story to its
endpoints and automated tests. The product backlog (section 8) is the single source of priority and status.

## Test

```bash
pytest          # 245 tests, in-memory SQLite, no Postgres needed
```

## Configuration (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | local Postgres | SQLAlchemy URL |
| `SECRET_KEY` | dev value | JWT signing key. **With `ENVIRONMENT=production` the app refuses to start unless it is 32+ characters and not a default** |
| `ENVIRONMENT` | `development` | `production` enables the strict check above |
| `ACCESS_TOKEN_MINUTES` | 60 | Token lifetime |
| `AUTO_CREATE_TABLES` | false | Dev shortcut that skips Alembic; leave false |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_WINDOW_SECONDS` | 5 / 300 | Failed-login throttle |
| `INVITE_EXPIRE_HOURS` | 72 | Technician invitation lifetime |
| `SMTP_USER`, `SMTP_PASSWORD` | empty | Emails new technicians their link (Gmail address and app password). Empty: off |
| `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWORD` | empty | Your SSLCommerz store. While empty, online payment is off and everything else works |
| `SSLCOMMERZ_URL` | `https://sandbox.sslcommerz.com` | Test payments. Real money: `https://securepay.sslcommerz.com` |
| `GOOGLE_CLIENT_ID` | FieldFlow's own | OAuth client ID of type "Web application". Empty uses the one in `app/config.py` |
| `GEMINI_API_KEY` | empty | Secret. Empty keeps the assistant and AI quotes off |
| `GEMINI_MODEL` / `GEMINI_FAST_MODEL` | `gemini-3.8-flash` / `gemini-3.5-flash-lite` | The first writes AI quotes, the fast one answers questions. Each steps in when the other is slow, busy or out of quota |
| `VAT_PERCENT` | 15 | Added to plan prices |
| `API_URL` / `WEB_URL` | localhost | Where the payer's browser comes back to |

## Roles and how accounts are created

| Role | How they get an account |
|---|---|
| Customer | Public `POST /auth/register` |
| Owner | Public `POST /auth/register` with `business_name` (creates the business) |
| Company technician | Owner calls `POST /businesses/me/invites` with name, email and phone, technician calls `POST /auth/accept-invite` |
| Independent technician | Public `POST /auth/register` with role `technician`; can later join a company with `POST /businesses/me/join` |
| Admin | CLI only: `python -m app.scripts.create_admin` |

## Endpoints

| Area | Endpoint | Who |
|---|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/invite`, `POST /auth/accept-invite` | public |
| | `GET /auth/google/config`, `POST /auth/google` | public |
| | `GET /auth/me`, `PATCH /auth/me/language` (FR12), `PATCH /auth/me/phone` | any logged-in user |
| Business | `GET /businesses/me` (plan + usage) | owner, technician |
| | `GET /businesses/me/technicians`, `PATCH …/technicians/{id}/active` | owner |
| | `POST/GET /businesses/me/invites`, `DELETE …/invites/{id}`, `DELETE …/technicians/{id}` (remove) | owner |
| | `POST /businesses/me/join`, `POST /businesses/me/leave` | technician |
| Locations | `GET /locations?q=` | public |
| | `GET /jobs/to-take`, `POST /jobs/{id}/take` | company technicians |
| | `GET /businesses/me/dashboard` | owner on Team or Business |
| AI | `GET /ai/config`, `POST /ai/chat` | public, limited per person |
| | `POST /ai/quote-draft/{job_id}` | owner, independent technician |
| Plans | `GET /plans` | public |
| | `POST/DELETE /businesses/me/plan-request` | owner, independent technician |
| Jobs | `POST /jobs` | owner, customer |
| | `GET /jobs` (`?status=&limit=&offset=`), `GET /jobs/{id}` | scoped by role |
| | `PATCH /jobs/{id}/assign` | owner |
| | `PATCH /jobs/{id}/status` | owner, assigned technician |
| | `PATCH /jobs/{id}/note` | the job's customer |
| | `POST /jobs/{id}/cancel`, `DELETE /jobs/{id}` | the job's customer |
| Notifications | `GET /notifications` (`?limit=&offset=`), `POST /notifications/read`, `POST /notifications/{id}/read` | any logged-in user, own only |
| Photos | `POST /jobs/{id}/photos`, `DELETE …/photos/{photo_id}` | the job's customer or owner |
| | `GET /jobs/{id}/photos/{photo_id}` | anyone who can see the job |
| Open jobs | `GET /open-jobs` (`?ignored=true`), `GET /open-jobs/{id}` | technician, owner |
| | `PUT/DELETE /open-jobs/{id}/ignore`, `PUT /open-jobs/{id}/bid` | technician, owner (names the technician) |
| | `DELETE /open-jobs/{id}/bid` | technician |
| Bids | `GET /bids` (`?waiting=true`, `?team=true`) | technician (own, or the company's sent bids), owner (company) |
| | `POST /bids/{id}/approve`, `POST /bids/{id}/reject` | owner |
| | `GET /jobs/{id}/bids` | the job's customer, owner (own team only), admin |
| | `POST /jobs/{id}/bids/{bid_id}/accept`, `…/decline` | the job's customer |
| Ratings | `PUT /jobs/{id}/rating` (after completion) | the job's customer |
| Profiles | `GET/PUT /technicians/me`, `POST /technicians/me/photos`, `DELETE …/photos/{id}` | technician |
| | `GET /technicians/{id}`, `GET /technicians/{id}/photos/{photo_id}` | customer, owner, admin, the technician |
| Check-ins (FR10) | `POST /jobs/{id}/checkins` | assigned technician |
| | `GET /jobs/{id}/checkins` | owner, technician, admin |
| Quotes | `POST /jobs/{id}/quotes`, `PUT /quotes/{id}/items`, `POST /quotes/{id}/send` | owner, independent technician on their own job |
| | `GET /jobs/{id}/quotes`, `GET /quotes/{id}` | owner, customer (no drafts), admin |
| | `POST /quotes/{id}/approve`, `POST /quotes/{id}/reject` | the job's customer |
| Admin | `GET /admin/users`, `PATCH /admin/users/{id}/active` | admin |
| | `GET /admin/businesses`, `PATCH /admin/businesses/{id}/plan` | admin |
| | `GET /admin/plan-requests`, `POST …/{id}/approve`, `…/decline` | admin |
| Payments | `GET /payments/config`, `GET /payments`, `GET /payments/{id}`, `POST /payments/{id}/check` | scoped by role |
| | `POST /payments/plan` | owner, independent technician |
| | `POST /payments/jobs/{id}` (online) | the job's customer |
| | `POST /payments/jobs/{id}/cash` | the technician or owner who received it |
| | `POST /payments/jobs/{id}/cash-paid` (paid in cash, waits for confirmation) | the job's customer |
| | `DELETE /payments/jobs/{id}/cash-paid` (take back, or not received) | customer, technician, owner |
| | `GET /payments/owed` | admin, owner, technician |
| | `POST /payments/{id}/accept` (a held payment) | admin |
| Health | `GET /health` | public |

**Job status flow:** `new → assigned → on_the_way → in_progress → completed` (no skipping, no going back).
**Cancelling:** the customer can cancel while the job is `new`, `assigned` or `on_the_way`; it becomes `cancelled` and stays in
everyone's list, and waiting bids close. A request no technician or business has had yet can also be deleted for good, with its photos and bids.
**Notifications:** `app/notify.py` adds a row for each person concerned, except the one who made the change, in the same
transaction as the change. The apps ask for new ones every 20 seconds and write the sentence in the reader's language.
**Open jobs:** a customer's request without `business_id` is open to every business's technicians; with one, only to
that business's. Accepting a bid assigns the technician, sets the business and price, and closes the other bids.
The customer gives `scheduled_at`, the date and time of the work, when posting a job (`POST /jobs`), and can change it with
`PATCH /jobs/{id}/visit` until they accept a bid. Technicians and owners can't set it.
**Quote status flow:** `draft → sent → approved | rejected`.

**Plan limits:**

| Plan | BDT / month | For | Technicians | Job opportunities / month | AI quotes / month | Dashboard | Can bid |
|---|---|---|---|---|---|---|---|
| free | 0 | everyone at first | 1 | 1 in total | 3 in total | no | no |
| solo | 500 + VAT | independent technician | 1 | 40 | 30 | no | yes |
| team | 2,000 + VAT | business | 5 | 200 | unlimited | yes | yes |
| business | 3,799 + VAT | business | 10 | 400 | unlimited | yes | yes |

Change them in `app/plans.py`. A job opportunity is a job sent to or added by the account, or a job it officially bid on; each
job counts once. A plan runs 30 days. After that, new bids, assignments and invitations stop; history and running work stay.
A job's budget never decides who needs a plan.

**Bids of a Team** (`businesses.is_team`) are official at once and stand side by side.
**Bids of a Business:** a technician's bid is `awaiting_approval` until the owner approves it, and only then can the customer see
it. A Business has one official bid per job; approving or placing another replaces it. An independent technician's bid is official at once.

**Payments:** the backend opens an SSLCommerz session, and when the browser returns it asks SSLCommerz whether transaction
and amount are right. Nothing the browser says is trusted, and each payment counts once. A wrong amount, a high-risk mark or a
second payment for the same job is held for the admin. No commission is taken. Money paid online for jobs reaches the one store
in `.env`; `/payments/owed` lists how much is due to whom, and handing it over happens outside the app.

## Structure

```
app/
  main.py, config.py, database.py, timeutil.py
  models.py        tables
  schemas.py       request/response models
  security.py      bcrypt, JWT, invite-token hashing
  deps.py          current_user, require_roles(...)
  ratelimit.py     login throttle
  plans.py         plan prices, limits, expiry and usage counting
  gemini.py        the calls to Google Gemini
  knowledge.md     what the assistant knows about FieldFlow; edit it to teach it more
  google_auth.py   checks Google's sign-in token
  team.py          technicians moving between their own account and a company
  notify.py        who is told what
  mailer.py        emails new technicians their link
  sslcommerz.py    the calls to the payment gateway
  routers/         auth, businesses, jobs (+check-ins), bids, photos, technicians, quotes, payments,
                   notifications, ai, admin
  scripts/create_admin.py
migrations/        Alembic (0001 = first schema, 0002 = open jobs, photos, bids, 0003 = budget, profiles, ratings,
                   0004 = subscriptions, independent technicians, bid approval, 0005 = payments,
                   0006 = notifications, cancelled jobs, 0007 = AI quote counting,
                   0008 = Team accounts, 0009 = job location,
                   0010 = name and phone of an invited technician,
                   0011 = bids without a time, 0012 = profile pictures)
tests/             245 tests
docs/PROJECT_DOCUMENTATION.md   sprint documentation (17 sections: stories, backlog, traceability)
.github/workflows/ci.yml        tests + migration check on every push
```

## Changing the database schema

```bash
# edit app/models.py, then:
alembic revision --autogenerate -m "describe the change"
alembic upgrade head
```

## Known limits

- The login throttle is in memory, so it is per process. Use Redis if you run several instances.
- Invitation tokens are returned in the API response; no email is sent yet.
- SSLCommerz's server-to-server notice can't reach a backend on localhost, so payments are confirmed when the browser returns or on "Check this payment".
- Refunds, payouts and exports are not built.
- The assistant can be wrong. AI quotes are only drafts: a person checks and sends them.
- Photos are stored in the database (5 per job, 10 per technician profile, 5 MB each). Move them to file storage if they grow large.
- Notifications show inside the website and the app while they are open. There is no push to a closed app, email or SMS.
- The website is in `../fieldflow-web`.

# FieldFlow AI: Project Documentation (Sprint 2 review)

> Items in **[brackets]** are details that are not in the code (names, dates, real feedback). Fill them in before presenting.
> Everything else describes what is actually in this repository at version 0.2.0.

---

## Version 0.5.0 addendum: subscriptions and payments

| Story | As a… | Acceptance criteria | Proving tests |
|---|---|---|---|
| **US29** Subscription plans | owner, independent technician | Free, Solo, Team, Business with price, seats and monthly job opportunities · only paid, unexpired plans can bid · the job's budget plays no part · expiry stops new bids, assignments and invitations and keeps history | `test_prices_and_limits_of_each_plan` *(plans_admin)*, `test_no_bids_without_a_running_paid_plan`, `test_budget_does_not_decide_who_needs_a_plan`, `test_expired_plan_keeps_history_and_running_work`, `test_plan_request_is_turned_on_by_the_admin` *(subscriptions)* |
| **US30** Owner approves bids | owner | Customers see a company bid only after approval · one official bid per company per job · the owner can bid directly and name the technician | `test_customer_sees_a_company_bid_only_after_the_owner_approves`, `test_owner_rejects_a_bid_and_the_technician_can_prepare_another`, `test_a_company_has_one_official_bid_on_a_job` *(subscriptions)* |
| **US31** Independent technicians | technician | Signs up without a business · one company at a time · joins by invitation, leaves or is removed, keeping profile, ratings and history · not while jobs are unfinished | `test_technician_can_sign_up_independently` *(auth)*, `test_independent_technician_joins_and_leaves_a_company`, `test_owner_removes_a_technician` *(subscriptions)* |
| **US32** Pay for a plan or a job | owner, technician, customer | SSLCommerz (bKash, Nagad, DBBL, cards) for both, cash for jobs · confirmed with SSLCommerz, never from the browser · counts once · suspicious payments wait for the admin | `test_plan_paid_online_turns_on_by_itself_once`, `test_customer_pays_a_finished_job_online`, `test_suspicious_payment_waits_for_the_admin`, `test_paying_twice_is_flagged`, `test_cash_is_confirmed_by_the_technician_or_owner`, `test_customer_reports_cash_and_the_technician_confirms` *(payments)* |

New tables: `plan_requests` (migration `0004`), `payments` (`0005`). `businesses` gains `plan_expires_at` and `is_solo`, `users` gains
`solo_business_id`, `bids` gains `business_id` and `submitted_at`. Migration `0004` puts existing businesses on Team for 30 days.

---

## Version 0.4.0 addendum: open jobs, bidding, profiles and ratings

Added after the Sprint 2 review. Sections 1–17 below still describe version 0.2.0, except where this table changes them.

| Story | As a… | Acceptance criteria | Proving tests |
|---|---|---|---|
| **US23** Request with category and photos | customer | A request needs no business (changes US11) · one of nine categories · up to 5 photos, JPEG/PNG/WebP, 5 MB each | `test_customer_request_without_a_business_is_open` *(jobs)*, `test_photos_are_seen_by_the_right_people`, `test_photo_limits` *(bids)* |
| **US24** See, ignore or bid on open jobs | technician | Sees open jobs of every business's customers, without the customer's name or phone · ignoring hides a job only for them · a bid has a price and a future time and can be changed or withdrawn · several technicians can bid; rival prices are private | `test_open_job_reaches_technicians_of_every_business`, `test_ignore_hides_the_job_for_that_technician_only`, `test_bidding_again_changes_the_bid_and_it_can_be_withdrawn`, `test_bids_are_private_between_businesses`, `test_bid_validation` *(bids)* |
| **US25** Accept one bid with a note | customer | Accepting assigns the technician, saves time and price, closes other bids · the note reaches the technician and can be changed until the job is done | `test_several_bids_then_customer_accepts_one_with_a_note`, `test_customer_can_change_the_note_until_the_job_is_done` *(bids)* |

| **US26** Budget and price offers | customer | A request carries a budget · a bid at another price is shown against the budget and needs the customer's yes · the customer can decline one bid and the technician can offer again · a bid changed a moment ago cannot be accepted by mistake | `test_budget_reaches_the_technician`, `test_declined_technician_can_offer_again_and_others_stay_open`, `test_cannot_accept_a_price_the_customer_has_not_seen` *(profiles)* |
| **US27** Technician profile | technician | Name, date of birth (shown only as age), gender, service area, up to 10 certificate or other photos · customers can read it, rival technicians cannot | `test_technician_builds_a_profile_customers_can_read`, `test_profile_rules`, `test_age` *(profiles)* |
| **US28** Rate the technician | customer | 1–5 stars and a comment, only after completion, one per job, can be changed · average and completed jobs show on the profile and next to each bid | `test_customer_rates_after_completion`, `test_owner_assigned_job_can_be_rated_too` *(profiles)* |

New tables (migration `0003`): `technician_profiles`, `technician_photos`, `ratings`. `jobs` gains `budget_bdt`.

New tables (migration `0002`): `bids`, `job_photos`, `job_ignores`. `jobs` gains `category`, `scheduled_at`, `agreed_price_bdt`
and `customer_note`, and `jobs.business_id` may be empty until a bid is accepted.

---

## 1. Project Overview

**FieldFlow AI** is a field-service management platform for small service businesses in Bangladesh: plumbers, electricians, AC and appliance repair, and similar trades.

An **owner** runs a business, receives job requests, assigns **technicians**, and sends **quotes** in BDT. A **customer** requests work and approves or rejects quotes. An **admin** supervises accounts and subscription plans. The interface language is Bangla by default, with English available.

| | |
|---|---|
| Product | FieldFlow AI backend API |
| Version | 0.2.0 |
| Roles | Admin, Owner, Technician, Customer |
| Delivered so far | Sprint 1 (auth foundation) and Sprint 2 (core workflow) |
| Not in this repository | Front end (web/mobile), AI features, payments |

---

## 2. Problem Statement & Objectives

**Problem.** Small service businesses coordinate by phone calls, paper notes and chat apps. Jobs are forgotten, quotes are informal and disputed later, owners cannot confirm a technician actually arrived, and there is no record of what the customer agreed to.

**Objectives**

| # | Objective | Status |
|---|---|---|
| O1 | One system for the whole job lifecycle (request → assign → travel → work → complete) | Done (API) |
| O2 | Digital quotes in BDT with a clear, timestamped approve/reject record | Done |
| O3 | Proof of arrival through GPS check-ins | Done |
| O4 | Secure, role-based access for four kinds of user | Done |
| O5 | Bangla-first experience with a remembered language | Done (preference stored; UI is the front end's job) |
| O6 | Subscription tiers by business size | Done (limits enforced; no billing) |

---

## 3. Agile Methodology

The project follows an iterative, incremental approach in **one-week sprints**. Each sprint ends with a working, tested increment, and the backlog is re-prioritised after each review.

- **Sprint 1** built the foundation everything else depends on: authentication, roles, the database schema.
- **Sprint 2** built the core workflow on top of it and paid down the technical debt found in the Sprint 1 review.
- Work is verified continuously: every push runs the test suite and a database-migration check (`.github/workflows/ci.yml`).

**[Sprint dates: Sprint 1 ____ to ____, Sprint 2 ____ to ____]**

---

## 4. Scrum & MoSCoW

**Scrum roles:** Product Owner **[name]** · Scrum Master **[name]** · Development Team **[names]**

**Events:** sprint planning → daily stand-up → sprint review → retrospective
**Artifacts:** product backlog, sprint backlog, increment (a tested API release)

### One chain, one set of IDs

Everything in this document is linked by ID, so any item can be followed in both directions:

```
Epic (E1–E6)
  └─ User story (US#)  ── acceptance criteria ── automated tests        (section 7, 17)
       ├─ Functional requirement (FR#)  / non-functional (NFR#)          (sections 5, 6)
       └─ Product-backlog item (same ID, with MoSCoW + sprint + status)  (section 8)
            └─ Sprint backlog (the items pulled into a sprint)           (sections 9, 16)
Technical enabler (TE#)  = backlog work with no user-facing story (migrations, CI, deployment)
```

- **The product backlog is the single source of truth for priority and status.** Sections 4, 7, 9, 14 and 16 refer to it and do not keep their own copies.
- A story's ID never changes. US1–US10 keep their original numbers; US11–US14 were added later to cover features that existed in code but had no story.

### MoSCoW prioritisation (summary)

The full per-item table is in section 8. Counts below match it.

| Priority | Meaning here | Items | Done |
|---|---|---|---:|
| **Must** | Release is unusable without it | US1, US2, US3, US4, US5, US11, US12, US15, US16, TE5 | 7 of 10 |
| **Should** | Important, but a workaround exists | US6, US7, US8, US13, US18, US19, US22, TE1, TE2, TE3, TE4, TE6 | 8 of 12 |
| **Could** | Nice to have | US9, US10, US14, US17, US20, US21 | 3 of 6 |
| **Won't (this release)** | Agreed out of scope | Online payments, AI features, offline mode **[confirm against your scope]** | n/a |

> **Where the earlier draft was ambiguous, I made a call** (change if the Product Owner disagrees):
> US11 (customer requests a job) and US12 (data isolation) are Must because jobs and NFR5 depend on them;
> US13 (deactivate technician) is Should; US17 (notify customer) is Could and US16 (deliver invites) is Must,
> because an invite that is never delivered blocks technician onboarding;
> front end (US22) was labelled "Start" in the Sprint 3 plan and is Should here.

---

## 5. Functional Requirements

Each requirement is delivered by one or more stories. Stories are specified in section 7.

| ID | Requirement | Story | Status | Where |
|---|---|---|---|---|
| FR1 | Register and log in with role-based accounts | US1, US2 | ✅ | `routers/auth.py`, `deps.py` |
| FR2 | Owner invites technicians; technician joins a business | US3, US13 | ✅ | `routers/businesses.py`, `auth.py` |
| FR3 | Owner or customer creates a job request | US4, US11 | ✅ | `routers/jobs.py` |
| FR4 | Owner assigns a job to a technician in their business | US4 | ✅ | `jobs.py` |
| FR5 | Job status moves new → assigned → on the way → in progress → completed | US5 | ✅ | `jobs.py` |
| FR6 | Owner builds a quote from line items in BDT with an automatic total | US7 | ✅ | `quotes.py` |
| FR7 | Owner sends a quote; customer approves or rejects it | US7 | ✅ | `quotes.py` |
| FR8 | Each role sees only its own jobs and quotes | US12 | ✅ | `jobs.py::can_view` |
| FR9 | Owner sees plan, technician and job usage | US9, US14 | ✅ | `businesses.py` |
| FR10 | Technician checks in with GPS coordinates on a job | US6 | ✅ | `jobs.py` |
| FR11 | Admin lists users, blocks/unblocks accounts, changes plans | US10 | ✅ | `routers/admin.py` |
| FR12 | User's language (bn/en) is saved and kept after logout | US8 | ✅ | `auth.py` |

> **FR2–FR9 and FR11 are numbers I assigned** because the code only referenced FR1, FR10, FR12. Rename them to match your own requirements document.

**Planned requirements (not yet built).** These get numbers when their stories are pulled into a sprint:

| ID | Requirement | Story |
|---|---|---|
| FR13 | User resets a forgotten password | US15 |
| FR14 | Invitations are delivered by email/SMS | US16 |
| FR15 | Customer is notified when a quote is sent or a job status changes | US17 |
| FR16 | New accounts verify their email address | US18 |
| FR17 | Session renews without re-entering the password | US19 |
| FR18 | Technician attaches photos and notes to a job | US20 |
| FR19 | Owner sees jobs-per-month and quote-approval reports | US21 |
| FR20 | Users reach all of the above through a web/mobile interface | US22 |

---

## 6. Non-Functional Requirements

| ID | Requirement | How it is met | Backlog item |
|---|---|---|---|
| NFR1 | Reliability | Versioned migrations; 71 automated tests; CI on every push | TE1, TE2, TE4 |
| NFR2 | Security | bcrypt hashing; JWT (HS256, 60 min); role guard on every protected route; tokens for invites stored only as SHA-256 hashes; blocked users locked out immediately (checked on every request) | US1, US2, US3 |
| NFR3 | Abuse protection | Login throttle: 5 failures per 5 minutes returns 429 | US2 (in-memory); TE6 (shared store, planned) |
| NFR4 | Configuration safety | `ENVIRONMENT=production` refuses to start with a weak or default `SECRET_KEY` | TE3 |
| NFR5 | Data privacy | Cross-business access returns 404, so job IDs cannot be probed; customers never see draft quotes | US12 |
| NFR6 | Documentation | OpenAPI docs generated at `/docs`; this document; README | all (definition of done) |
| NFR7 | Maintainability | Layered structure (routers, schemas, models, deps); typed models | TE1 |
| NFR8 | Portability | Docker Compose database; settings from environment variables | TE5 (API container, planned) |
| NFR9 | Localisation | Bangla default; password length checked in bytes so Bangla passwords can't silently truncate | US1, US8 |
| NFR10 | Performance | Indexed foreign keys; paginated lists (default 50, max 200) | US12 |

---

## 7. User Stories & Acceptance Criteria

Every story carries its priority, sprint, status and the requirements it delivers. Each **acceptance criterion** is checked by an automated test; section 17 names the tests. Stories are grouped into epics.

| Epic | Theme | Stories |
|---|---|---|
| **E1** | Accounts & access | US1, US2, US3, US8, US13 |
| **E2** | Job workflow | US4, US5, US6, US11 |
| **E3** | Quotes | US7 |
| **E4** | Business & platform control | US9, US10, US12, US14 |
| **E5** | Reach real users (Sprint 3) | US15, US16, US17, US18, US19, US22 |
| **E6** | Field value-add (later) | US20, US21 |

### E1 · Accounts & access

**US1 – Owner registers.** *As a business owner, I want to register my business so I can manage jobs and staff.*

`Must` · Sprint 1 · ✅ Done · FR1, NFR2, NFR9

- Returns 201 and creates the account and a business
- A missing business name returns 422
- A duplicate email returns 409
- Passwords are stored hashed; shorter than 8 characters or longer than 72 bytes is rejected
- Admin accounts cannot be created through public sign-up

**US2 – Log in securely.** *As a user, I want to log in so I can reach my role's features.*

`Must` · Sprint 1 (throttle and expiry hardening in Sprint 2) · ✅ Done · FR1, NFR2, NFR3

- Correct credentials return a token and profile
- A wrong password returns 401
- Protected routes return 401 without a valid token; expired or wrongly signed tokens are refused
- A blocked account returns 403 and any existing token stops working
- Five wrong attempts return 429 with a `Retry-After` header; a successful login resets the count

**US3 – Technician joins by invitation.** *As an owner, I want to invite a technician so only people I choose join my business.*

`Must` · Sprint 2 · ✅ Done · FR2, NFR2

- The invite is bound to one email and expires after 72 hours
- It can be used once and can be revoked
- Sending a new invite to the same email replaces the old one
- An email that already has an account cannot be invited
- Public sign-up as a technician is refused (403)

**US8 – Language.** *As a user, I want my language remembered.*

`Should` · Sprint 1 · ✅ Done · FR12, NFR9

- Only `bn` or `en` accepted; the choice persists across logins
- New accounts default to Bangla

**US13 – Owner manages technicians.** *As an owner, I want to deactivate a technician who has left so they can no longer access my business.*

`Should` · Sprint 2 · ✅ Done · FR2 *(added retroactively: the feature existed without a story)*

- An owner can deactivate and reactivate technicians in their own business
- A deactivated technician is locked out immediately
- An owner cannot touch a technician of another business

### E2 · Job workflow

**US4 – Create and assign a job.** *As an owner, I want to create a job and assign it so the right person goes.*

`Must` · Sprint 2 · ✅ Done · FR3, FR4

- A new job starts with status `new`; an owner can link it to a customer account by email
- Only an active technician **of my business** can be assigned
- A job cannot be reassigned once work has started

**US5 – Track progress.** *As an owner or technician, I want to update status so everyone sees progress.*

`Must` · Sprint 2 · ✅ Done · FR5

- Statuses move strictly forward, one step at a time
- A technician can only update jobs assigned to them

**US6 – Prove arrival.** *As an owner, I want GPS check-ins so I know the technician arrived.*

`Should` · Sprint 2 · ✅ Done · FR10

- Latitude must be −90…90 and longitude −180…180
- Only the assigned technician can check in, and only on active jobs
- The owner sees check-ins in order

**US11 – Customer requests a job.** *As a customer, I want to request work from a business so the owner knows what I need.*

`Must` · Sprint 2 · ✅ Done · FR3 *(added retroactively)*

- A customer must name the business; otherwise 422
- The job is created with status `new` and linked to the customer
- A request is refused (403) if the business has used up its monthly job limit (see US9)

### E3 · Quotes

**US7 – Quote and approve.** *As an owner, I want to send a quote the customer can approve so the price is agreed in writing.*

`Should` · Sprint 2 · ✅ Done · FR6, FR7

- The total is computed from quantity × unit price in BDT
- Drafts can be edited; sent quotes cannot
- A quote can only be sent for a job linked to a customer account
- The customer can approve or reject a sent quote once; the decision time is recorded
- Only the job's own customer can decide

### E4 · Business & platform control

**US9 – Plans.** *As the platform, I want limits per plan so pricing tiers mean something.*

`Could` · Sprint 2 · ✅ Done · FR9

- Inviting beyond the technician limit returns 403; pending invites count toward the limit
- Creating jobs beyond the monthly limit returns 403
- Upgrading the plan unlocks the higher limit; the `business` plan has no job cap

**US10 – Administration.** *As an admin, I want to block accounts and change plans.*

`Could` · Sprint 2 · ✅ Done · FR11

- Admins can list users (filtered by role), block and unblock them
- Admins cannot block themselves
- Admins see all jobs
- Admin accounts exist only through the command-line tool, which applies the same email rules as the API

**US12 – Each role sees only its own data.** *As a user, I want to see only the jobs and quotes that concern me so private business data stays private.*

`Must` · Sprint 2 · ✅ Done · FR8, NFR5, NFR10 *(added retroactively)*

- Owners see their business's jobs, technicians see assigned jobs, customers see their own
- A job or quote outside your scope returns 404, not 403
- Customers never see draft quotes
- Lists are paginated and can be filtered by status
- Customer and technician accounts get 403 on owner-only endpoints

**US14 – Owner sees plan usage.** *As an owner, I want to see my plan and how much of it I have used so I know when to upgrade.*

`Could` · Sprint 2 · ✅ Done · FR9 *(added retroactively)*

- `GET /businesses/me` returns plan, technician count and jobs this month against the limits

### E5 · Reach real users (Sprint 3, proposed)

**US15 – Password reset.** *As a user who forgot my password, I want to reset it so I am not locked out for good.*

`Must` · Sprint 3 · ⬜ Planned · FR13

- *(draft)* A reset link is emailed, single-use, expiring
- A successful reset invalidates old tokens
- The request does not reveal whether the email has an account

**US16 – Invitations are delivered.** *As an owner, I want the invitation sent to the technician automatically so I don't copy tokens by hand.*

`Must` · Sprint 3 · ⬜ Planned · FR14

- *(draft)* Creating an invite sends an email/SMS containing the join link
- The token is no longer returned in the API response in production

**US17 – Customer is notified.** *As a customer, I want to be told when a quote arrives or my job moves on so I don't have to keep checking.*

`Could` · Sprint 3 or later · ⬜ Planned · FR15

- *(draft)* Sending a quote notifies the customer; each status change can notify them

**US18 – Verified email at sign-up.** *As the platform, I want new owners to verify their email so fake accounts are limited.*

`Should` · Sprint 3 · ⬜ Planned · FR16

- *(draft)* An unverified account cannot create jobs or invites

**US19 – Stay logged in.** *As a user, I want my session to renew so I am not logged out every hour.*

`Should` · Sprint 3 · ⬜ Planned · FR17

- *(draft)* A refresh token renews access; blocking a user revokes it

**US22 – Use it from a screen.** *As an owner, technician or customer, I want a web/mobile interface so I can use FieldFlow without Swagger.*

`Should` · Sprint 3 (start) · ⬜ Planned · FR20

- *(draft)* Sprint 3 slice: login, job list, job detail, in Bangla and English

### E6 · Field value-add (later)

**US20 – Job photos and notes.** *As a technician, I want to attach photos and notes to a job so the owner sees what was done.*

`Could` · Later · ⬜ Planned · FR18

- *(draft)* Only the assigned technician can add; owner and customer can view

**US21 – Reports.** *As an owner, I want monthly job and quote-approval figures so I can see how the business is doing.*

`Could` · Later · ⬜ Planned · FR19

- *(draft)* Jobs per month and quote approval rate for my business only

> Criteria marked *(draft)* are proposals for stories not yet built. Agree them with the Product Owner during Sprint 3 planning.

---

## 8. Product Backlog & Sprint Backlog

### Product backlog (priority order)

This is the single list of everything the team has built or plans to build. Stories (US) are user-facing; **technical enablers (TE)** are work users never see but the product depends on.

| Order | ID | Item | Epic | MoSCoW | Sprint | Status |
|--:|---|---|---|---|---|---|
| 1 | US1 | Owner registers | E1 | Must | 1 | ✅ |
| 2 | US2 | Log in securely | E1 | Must | 1–2 | ✅ |
| 3 | US8 | Language remembered | E1 | Should | 1 | ✅ |
| 4 | US4 | Create and assign a job | E2 | Must | 2 | ✅ |
| 5 | US11 | Customer requests a job | E2 | Must | 2 | ✅ |
| 6 | US5 | Track progress | E2 | Must | 2 | ✅ |
| 7 | US3 | Technician joins by invitation | E1 | Must | 2 | ✅ |
| 8 | US12 | Each role sees only its own data | E4 | Must | 2 | ✅ |
| 9 | US6 | GPS check-in | E2 | Should | 2 | ✅ |
| 10 | US7 | Quote and approve | E3 | Should | 2 | ✅ |
| 11 | US13 | Owner manages technicians | E1 | Should | 2 | ✅ |
| 12 | TE1 | Alembic migrations (tables created by migration, not at startup) | – | Should | 2 | ✅ |
| 13 | TE2 | CI pipeline (tests + migration check) | – | Should | 2 | ✅ |
| 14 | TE3 | Configuration safety (strong-secret check, timezone-aware timestamps) | – | Should | 2 | ✅ |
| 15 | TE4 | Test-harness repairs (no Postgres at import; no `app` shadowing) | – | Should | 2 | ✅ |
| 16 | US9 | Plan limits | E4 | Could | 2 | ✅ |
| 17 | US14 | Owner sees plan usage | E4 | Could | 2 | ✅ |
| 18 | US10 | Administration (API + CLI) | E4 | Could | 2 | ✅ |
| 19 | US15 | Password reset | E5 | Must | 3 | ⬜ |
| 20 | US16 | Invitations delivered by email/SMS | E5 | Must | 3 | ⬜ |
| 21 | TE5 | Dockerfile for the API and deployment | – | Must | 3 | ⬜ |
| 22 | US18 | Verified email at sign-up | E5 | Should | 3 | ⬜ |
| 23 | US19 | Refresh tokens | E5 | Should | 3 | ⬜ |
| 24 | TE6 | Move login throttle to Redis | – | Should | 3 | ⬜ |
| 25 | US22 | Front end: login, job list, job detail | E5 | Should | 3+ | ⬜ |
| 26 | US17 | Customer notifications (quotes, status) | E5 | Could | 3 or later | ⬜ |
| 27 | US20 | Job photos and notes | E6 | Could | Later | ⬜ |
| 28 | US21 | Reports | E6 | Could | Later | ⬜ |

**Done: 18 of 28.** Open: 10 (all delivery, onboarding and front-end work).

### Sprint 2 backlog

The items below were pulled from the product backlog into Sprint 2. Nothing in the sprint exists outside the backlog.

| Backlog item | Tasks | Status |
|---|---|---|
| TE4 | Fix: tests no longer need Postgres at import time · Fix: test import no longer shadows the FastAPI app | ✅ |
| TE1 | Tables created by migration, not at startup | ✅ |
| US3 | Invite flow (create, list, revoke, accept) | ✅ |
| US13 | Technician list and activate/deactivate | ✅ |
| US4, US11, US5, US12 | Job endpoints (create, list, get, assign, status) | ✅ |
| US6 | Check-in endpoints | ✅ |
| US7 | Quote endpoints (create, edit, send, approve, reject) | ✅ |
| US9, US14 | Plan limits and usage endpoint | ✅ |
| US10 | Admin endpoints and admin CLI | ✅ |
| US2, TE3 | Login throttle · strong-secret check · timezone-aware timestamps | ✅ |
| US2, US12 | Role-guard, expiry and inactive-user tests | ✅ |
| TE2 | CI workflow | ✅ |

---

## 9. Current Sprint Goal & Tasks

**Sprint 2 goal:** *An owner can take a job from request to completion: invite a technician, assign the job, track status with GPS check-ins, and get a quote approved by the customer.*

**Stories that deliver the goal:** US3 (invite) → US4 (assign) → US5 + US6 (status, GPS) → US7 (quote). The tasks are listed per backlog item in section 8.

**Result:** goal met. The full path was exercised against a real PostgreSQL database (see section 13). All 14 stories in scope are accepted; see section 17 for the test evidence.

**Sprint 3 goal (proposed):** *Make it usable by real people: deliver invites by email/SMS, add password reset, containerise the API and deploy it.* The sprint backlog is in section 16.

---

## 10. System Architecture & Diagrams

### Architecture

```mermaid
flowchart LR
    subgraph Clients
        W[Web / Mobile app<br/><i>not in this repo</i>]
        D[Swagger UI /docs]
    end
    subgraph API["FastAPI service"]
        R[Routers<br/>auth · businesses · jobs · quotes · admin]
        G[Guards<br/>JWT + require_roles]
        S[Schemas<br/>Pydantic validation]
        P[Plan limits]
        L[Login throttle]
    end
    DB[(PostgreSQL)]
    M[Alembic migrations]
    W --> R
    D --> R
    R --> G
    R --> S
    R --> P
    R --> L
    R -->|SQLAlchemy| DB
    M --> DB
```

### Data model

```mermaid
erDiagram
    BUSINESS ||--o{ USER : employs
    BUSINESS ||--o{ JOB : receives
    BUSINESS ||--o{ INVITE : issues
    USER ||--o{ JOB : "requests (customer)"
    USER ||--o{ JOB : "works (technician)"
    JOB ||--o{ QUOTE : has
    QUOTE ||--|{ QUOTE_ITEM : contains
    JOB ||--o{ CHECKIN : records
    USER ||--o{ CHECKIN : makes

    BUSINESS { int id string name enum plan }
    USER { int id string email enum role string language bool is_active }
    INVITE { int id string email string token_hash datetime expires_at }
    JOB { int id string title enum status string address }
    QUOTE { int id enum status string language datetime decided_at }
    QUOTE_ITEM { int id string description int quantity numeric unit_price_bdt }
    CHECKIN { int id float latitude float longitude }
```

### Job and quote lifecycles

```mermaid
stateDiagram-v2
    direction LR
    [*] --> new
    new --> assigned: owner assigns
    assigned --> on_the_way
    on_the_way --> in_progress
    in_progress --> completed
    completed --> [*]
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> draft
    draft --> sent: owner sends
    sent --> approved: customer
    sent --> rejected: customer
```

### Who can do what

| | Admin | Owner | Technician | Customer |
|---|:-:|:-:|:-:|:-:|
| Register publicly | ✗ (CLI) | ✓ | ✗ (invite) | ✓ |
| Create job | ✗ | ✓ | ✗ | ✓ |
| See jobs | all | own business | assigned to them | their own |
| Assign job | ✗ | ✓ | ✗ | ✗ |
| Update status | ✗ | ✓ | ✓ (own) | ✗ |
| Check in (GPS) | ✗ | ✗ | ✓ | ✗ |
| Create/send quote | ✗ | ✓ | ✗ | ✗ |
| Approve/reject quote | ✗ | ✗ | ✗ | ✓ |
| Invite technicians | ✗ | ✓ | ✗ | ✗ |
| Block users / change plans | ✓ | ✗ | ✗ | ✗ |

---

## 11. Technology Stack

| Layer | Technology |
|---|---|
| API framework | FastAPI 0.115, Uvicorn |
| Language | Python 3.12 |
| Database | PostgreSQL 16 (Docker Compose) |
| ORM / migrations | SQLAlchemy 2.0, Alembic 1.13 |
| Validation | Pydantic 2 (+ email-validator) |
| Security | passlib + bcrypt, python-jose (JWT) |
| Testing | pytest, FastAPI TestClient, in-memory SQLite |
| CI | GitHub Actions |

---

## 12. Current Implementation / Live Demo

**Start-up**
```bash
docker compose up -d
alembic upgrade head
ADMIN_PASSWORD='…' python -m app.scripts.create_admin admin@yourdomain.com "Admin"
uvicorn app.main:app --reload       # then open http://localhost:8000/docs
```

**Demo script (about 5 minutes, in Swagger UI)**

1. `POST /auth/register`: register an **owner** with a business name.
2. `POST /auth/register`: register a **customer**.
3. Log in as the owner, click **Authorize**, paste the token.
4. `POST /businesses/me/invites`: invite `tech@example.com`; copy the token from the response.
5. `POST /auth/accept-invite`: the technician creates their account.
6. `POST /jobs`: create a job, linking the customer by email.
7. `PATCH /jobs/{id}/assign`: assign to the technician.
8. Log in as the technician: `PATCH …/status` → `on_the_way`, then `POST …/checkins` with GPS.
9. Log in as the owner: `POST /jobs/{id}/quotes`, then `POST /quotes/{id}/send`.
10. Log in as the customer: `POST /quotes/{id}/approve`.
11. Technician finishes the job (`in_progress` → `completed`).
12. Show the guards: technician calls `POST /businesses/me/invites` → 403; ask for a job in another business → 404.

---

## 13. Testing & QA

**Automated tests: 71, all passing (about 2 seconds).**

| File | Tests | Covers |
|---|---:|---|
| `test_auth.py` | 20 | registration, login, hashing, expiry, forged tokens, blocked users, throttle, language, production secret check |
| `test_roles.py` | 4 | 401/403 on every role boundary |
| `test_invites.py` | 9 | invite lifecycle, reuse, expiry, revoke, cross-business isolation |
| `test_jobs.py` | 11 | creation, assignment, strict status flow, visibility scoping, pagination |
| `test_checkins.py` | 5 | GPS validation, permissions, active-job rule |
| `test_quotes.py` | 10 | totals, approval flow, draft privacy, edit rules, validation |
| `test_plans_admin.py` | 12 | plan limits, admin actions, admin CLI rules |

**Also verified manually**

- Migrations: upgrade → drift check → downgrade → upgrade, on **both SQLite and real PostgreSQL 16**.
- End-to-end run through a live server on PostgreSQL (full owner → technician → customer workflow), run with `ENVIRONMENT=production` and a strong secret.

**Defects found by QA this sprint (all fixed)**

| Defect | Found by | Fix |
|---|---|---|
| `pytest` failed with "connection refused": the app created tables on import | Running the Sprint 1 tests | Table creation moved to Alembic / opt-in startup flag |
| Every test failed with `AttributeError`: `import app.models` shadowed the FastAPI `app` | Running the Sprint 1 tests | Shared `conftest.py` with safe imports |
| Admin created via CLI with a `.test` email caused HTTP 500 on login | Live run on PostgreSQL | CLI validates emails with the same rules as the API; regression test added |
| Downgrading on PostgreSQL left enum types behind (re-upgrade would fail) | Reviewing the generated migration | Downgrade drops the enum types; verified on PostgreSQL |

**Not yet covered:** load/performance testing, security penetration testing, front-end/UI testing, email delivery.

---

## 14. Progress, Challenges & Risks

**Progress:** 18 of 28 product-backlog items are done (US1–US14 and enablers TE1–TE4: the whole API workflow), backed by 71 tests, migrations, and CI. The 10 open items (US15–US22, TE5, TE6) are delivery, onboarding and front-end work. About 1,100 lines of application code and 700 lines of tests.

**Challenges**
- Sprint 1 tests could not run as delivered (two bugs, now fixed).
- SQLite (tests) and PostgreSQL (production) behave differently in places (enum types, for example), so tests alone are not enough; CI also runs the migrations against real PostgreSQL.

**Risk register**

| Risk | Impact | Status / mitigation |
|---|---|---|
| Weak `SECRET_KEY` in production | High | **Mitigated**: app refuses to start |
| Brute-force login | High | **Mitigated**: throttle (in-memory) |
| Schema drift between code and database | Med | **Mitigated**: Alembic + `alembic check` in CI |
| Anyone can self-register as an owner | Med | Open: US18 email verification |
| Login throttle resets on restart and isn't shared between instances | Med | Open: TE6, move to Redis before scaling out |
| Invite tokens returned in API response, not emailed | Med | Open: US16 (Sprint 3) |
| No password reset | Med | Open: US15 (Sprint 3) |
| No refresh tokens (users re-login every 60 min) | Low | Open: US19 |
| Plan limits are placeholder numbers | Low | Confirm pricing with the Product Owner |
| No front end yet | High (for users) | Open: US22 (Sprint 3+) |

---

## 15. Sprint Retrospective

> This is a **draft based on the evidence in the repository**. Replace or extend it with your team's actual discussion.

**What went well**
- The Sprint 1 schema was good enough that Sprint 2 needed no table redesign, only one new table (`invites`).
- Security was designed in from the start (hashing, role guard, hashed invite tokens).
- Testing against real PostgreSQL caught a bug that SQLite tests could not.

**What did not go well**
- Sprint 1 delivered tests that did not run, because nobody ran `pytest` in a clean environment before the review.
- Some requirement numbers existed only in code comments, not in a single requirements list.

**What we will change**
- CI now runs tests on every push; no more unverified deliveries.
- Run the real database check before each sprint review.
- Keep one numbered requirements list and keep the README in sync with the code. *(Done in this revision: stories, requirements, backlog, sprint plans and tests now share IDs; see sections 4 and 17.)*

---

## 16. Next Sprint Plan (Sprint 3)

**Goal:** *Real people can be onboarded and notified, and the API can be deployed.*

**Sprint 3 backlog** (pulled from the product backlog in section 8, in priority order):

| Priority | ID | Task | Why |
|---|---|---|---|
| Must | US16 | Send invites by email (and/or SMS) | Invite tokens are currently only in the API response |
| Must | US15 | Password reset flow | Locked-out users have no recovery |
| Must | TE5 | Dockerfile for the API + deployment to a host | Needed to put it in front of users |
| Should | US18 | Email verification at registration | Stops fake owner sign-ups |
| Should | US19 | Refresh tokens | Better UX than hourly re-login |
| Should | TE6 | Move login throttle to Redis | Needed before running 2+ instances |
| Should (start) | US22 | Front end: login, job list, job detail | Users need a UI |
| Could, if capacity allows | US17 | Notify customers of quotes and status changes | Reuses the email delivery built for US16 |

**Not in Sprint 3:** US20 (job photos/notes) and US21 (reports) stay in the product backlog as *Later*. The earlier plan listed them under *Could*; they were moved out so the Must items are not put at risk.

**Definition of ready (a story enters a sprint only if):** it has an ID in the product backlog · acceptance criteria agreed with the Product Owner · requirement (FR/NFR) assigned.

**Definition of done (every item):** code reviewed · tests written and passing in CI · migration included if the schema changed · README/docs updated · acceptance criteria and test names recorded in section 17 · demonstrated in the sprint review.

---

## 17. Traceability Matrix

How to read it: pick a story, see which requirements it delivers, which endpoints implement it, and which automated tests prove its acceptance criteria. Test names are in `tests/` (file in brackets).

| Story | Requirements | Endpoints | Proving tests |
|---|---|---|---|
| **US1** | FR1, NFR2, NFR9 | `POST /auth/register` | `test_register_and_login`, `test_duplicate_email_rejected`, `test_owner_needs_business_name`, `test_password_is_stored_hashed`, `test_short_password_rejected`, `test_password_over_72_bytes_rejected`, `test_admin_cannot_self_register` *(auth)* |
| **US2** | FR1, NFR2, NFR3 | `POST /auth/login`, `GET /auth/me` | `test_wrong_password_rejected`, `test_me_requires_token`, `test_expired_token_rejected`, `test_token_signed_with_wrong_key_rejected`, `test_blocked_user_cannot_login_or_use_old_token`, `test_login_is_throttled_after_repeated_failures`, `test_successful_login_resets_throttle` *(auth)*, `test_endpoints_require_authentication` *(roles)* |
| **US3** | FR2, NFR2 | `POST/GET /businesses/me/invites`, `DELETE …/invites/{id}`, `POST /auth/accept-invite` | `test_owner_invites_and_technician_joins`, `test_token_is_stored_hashed`, `test_invite_cannot_be_reused`, `test_wrong_or_expired_token_rejected`, `test_cannot_invite_existing_account`, `test_revoked_invite_stops_working`, `test_reinviting_replaces_the_old_invite` *(invites)*, `test_technician_cannot_self_register` *(auth)* |
| **US4** | FR3, FR4 | `POST /jobs`, `PATCH /jobs/{id}/assign` | `test_owner_creates_job_and_it_starts_new`, `test_owner_links_customer_by_email`, `test_cannot_assign_technician_from_another_business`, `test_cannot_reassign_after_work_starts` *(jobs)* |
| **US5** | FR5 | `PATCH /jobs/{id}/status` | `test_assign_then_full_status_flow`, `test_cannot_skip_status_steps_or_go_backwards`, `test_unassigned_technician_cannot_see_or_change_job` *(jobs)* |
| **US6** | FR10 | `POST/GET /jobs/{id}/checkins` | `test_technician_checks_in_with_gps`, `test_owner_sees_checkins_in_order`, `test_invalid_coordinates_rejected`, `test_checkin_blocked_on_new_or_completed_jobs`, `test_other_technician_cannot_check_in_and_customer_cannot_read` *(checkins)* |
| **US7** | FR6, FR7 | `POST /jobs/{id}/quotes`, `PUT /quotes/{id}/items`, `POST /quotes/{id}/send`, `…/approve`, `…/reject` | `test_quote_totals_are_computed_in_bdt`, `test_full_approval_flow`, `test_customer_can_reject`, `test_cannot_decide_a_draft_or_decide_twice`, `test_only_the_jobs_customer_can_decide`, `test_draft_can_be_edited_but_sent_cannot`, `test_cannot_send_quote_for_job_without_customer`, `test_quote_validation` *(quotes)* |
| **US8** | FR12, NFR9 | `PATCH /auth/me/language` | `test_language_is_saved`, `test_language_rejects_other_values`, `test_default_language_is_bangla` *(auth)* |
| **US9** | FR9 | `POST …/invites`, `POST /jobs` (limit checks) | `test_free_plan_allows_one_technician`, `test_pending_invites_count_toward_the_limit`, `test_upgrading_plan_unlocks_more_technicians`, `test_free_plan_monthly_job_limit`, `test_business_plan_has_no_job_cap` *(plans_admin)* |
| **US10** | FR11 | `GET /admin/users`, `PATCH …/active`, `GET /admin/businesses`, `PATCH …/plan`, `create_admin` CLI | `test_admin_lists_users_and_filters_by_role`, `test_admin_can_block_and_unblock`, `test_admin_cannot_block_self`, `test_admin_sees_all_jobs`, `test_create_admin_script_rules`, `test_create_admin_rejects_emails_the_api_would_reject` *(plans_admin)*, `test_non_admin_cannot_use_admin_endpoints` *(roles)* |
| **US11** | FR3 | `POST /jobs` (customer) | `test_customer_requests_job_from_a_business`, `test_customer_must_name_a_business` *(jobs)* |
| **US12** | FR8, NFR5, NFR10 | `GET /jobs`, `GET /jobs/{id}`, `GET /quotes/{id}` | `test_visibility_is_scoped_per_role`, `test_list_filters_by_status_and_paginates` *(jobs)*, `test_customer_never_sees_drafts`, `test_other_business_owner_cannot_touch_quote` *(quotes)*, `test_customer_cannot_use_owner_endpoints`, `test_technician_cannot_create_jobs_or_invites` *(roles)* |
| **US13** | FR2 | `GET /businesses/me/technicians`, `PATCH …/technicians/{id}/active` | `test_owner_can_deactivate_technician_and_they_are_locked_out`, `test_owner_cannot_touch_another_business_technician` *(invites)* |
| **US14** | FR9 | `GET /businesses/me` | `test_usage_endpoint_for_owner` *(plans_admin)* |
| **Health check** | NFR6 | `GET /health` | `test_health` *(auth)* |
| **TE3** | NFR4 | startup check in `config.py` | `test_production_refuses_weak_secret` *(auth)* |
| **US15–US22, TE5, TE6** | FR13–FR20, NFR3, NFR8 | not yet built | none yet: tests are written with each story |

**Coverage check:** every FR1–FR12 is delivered by at least one story, every story US1–US14 has at least one proving test, and every open backlog item has a priority and a sprint.

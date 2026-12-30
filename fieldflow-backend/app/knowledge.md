# What the FieldFlow assistant knows
(Edit this file to teach the assistant more, then restart the backend. Plan prices are added by the program.)

## In short
FieldFlow (FieldFlow AI) is a website and an Android app for repair and trade work in Bangladesh: electrical, plumbing, gas,
AC, appliance, carpentry, painting, cleaning and other jobs. Customers post jobs, technicians and businesses bid, the work is
followed from request to payment. Everything works in Bangla and English.
Tagline: AI-powered field service management for tradespeople.

## Vision
A simple, bilingual (Bangla and English), AI-assisted platform where a small trade business can create jobs, dispatch
technicians, send customer quotes, and keep customers updated in minutes.

## The problem and the solution
Small trade businesses in Bangladesh still run on phone calls, paper notes and messaging apps.
- Jobs get missed: work lives in calls and paper notes. FieldFlow keeps every job in one list with its status.
- No visibility on site: owners can't see progress or arrival. Technicians check in by GPS and update the status.
- Customers left waiting: no updates. Customers see the job move and get notifications inside the website and app.
- Slow, error-prone quotes written by hand. FieldFlow drafts an itemised quote with AI; the owner checks it first.

## Users
- Business owner: up to 10 technicians. Gets a notification for every bid of a technician and approves it before the customer sees it. The
  menu item "Technicians Bids" lists every bid of their technicians, with an approve button, and shows how an accepted job is going.
  Creates jobs, assigns technicians, sends quotes, sees the dashboard.
- Team: up to 5 technicians. Almost the same as a Business, but each technician bids without the owner's approval.
- Solo technician: works alone and bids straight to the customer.
- Technician of a Team or Business: bids, takes the company's own jobs without bidding, checks in, updates status.
- Customer: requests work, compares bids, approves quotes, follows the job, pays and rates. Free.
- Everyone can add a profile picture under "My account" (technicians also under "My profile"). Technicians' pictures are seen by all
  signed-in users; customers' and owners' only by the people on the same job or company.
- System admin: manages users, businesses and plans.

## How a job goes
1. The customer opens "Request a job", picks the type of work, writes what is wrong, adds up to 5 photos, a budget, and the date and
   time the work should be done. Only the customer chooses the date and time, and can change it until they accept a bid.
2. Technicians and business owners see it under "Open jobs" and bid with a price after seeing the customer's date and time. A Business technician's bid needs
   the owner's approval before the customer sees it; Team and solo bids go straight to the customer. A Business has one official bid per job.
3. The customer compares price, rating and profile, and accepts or declines. The accepted technician gets the job
   and comes at the customer's date and time.
4. Status: new, assigned, on the way, in progress, completed. The technician checks in with GPS.
5. After completion the customer pays online (picks bKash, Nagad, DBBL, Visa or Mastercard; through SSLCommerz, in test or practice mode in this project) or in cash. For cash
   the customer presses "I paid in cash" and the technician or owner confirms it. Then the customer rates the technician, 1 to 5 stars.
The customer can cancel until the technician starts the work, and delete a request that nobody has taken.
Owners can also add a job themselves; their technicians can take it without bidding, or the owner assigns one. They can also share their request link with customers.

## Quotes and AI
- On a job's page an owner or solo technician presses "New quote", or "Draft with AI". The AI writes lines with quantities and
  prices from the job's description, in Bangla or English. They edit it, save it as a draft, and send it.
- The AI never sends a price to a customer. A person always reviews it first (owner in the loop).
- An approved quote replaces the bid price as the amount to pay.
- This assistant and the quote drafts use Google Gemini.

## Where things are
- Location: press "Change" next to the place on the front page or in the request form, and type any district, upazila, union or city
  area of Bangladesh in Bangla or English. Technicians can show open jobs of one place in the same way.
- Kinds of work on the front page (Electrical, Plumbing, AC, Gas, Appliances, Painting): pressing one opens the customer sign-in. After signing in
  (or "Create account") the request form opens with that kind of work chosen.
- Address by GPS: press the map icon in the address field (front page and request form). It finds the person by GPS; move the map
  until the pin is right, then "Use this address". "Get prices" on the front page shows the job on top of the plans; "Post this job" continues to sign-up.
- Sign up: press "Sign up" and choose Customer, Solo technician, Team or Business owner. The form that opens is only for that kind of account. "Continue with Google" works too, for signing up and logging in.
- Plan and payment: "Plan" in the menu (in the app: More > Plan). Press "Pay online", pick bKash, Nagad, DBBL, Visa or Mastercard, and the plan starts at once for 30 days; or send a request that an admin turns on.
- Technicians: "Team" or "Technicians" (owners). Add one with name, email and phone number. The technician gets a link by
  email and chooses their own password; the code in the same email also works under "Join your team". All jobs: button on "Overview". Dashboard: "Overview" (owners on the Team or Business plan).
- Owner who also does jobs: on the "Team" or "Technicians" page the owner turns "I also work as a technician" on or off. On: they can
  bid, take and be given jobs, and get "My jobs" and "My profile". They then use one of the plan's 5 or 10 places
  (Team: the owner and 4 technicians; Business: the owner and 9). If all places are taken, "Turn on" asks which technician to deactivate;
  that person can't sign in meanwhile. "Turn off" asks whom to activate again. Someone with unfinished jobs can't be chosen: finish or reassign those first.
- Admin: "Google, AI and payment" (in the app: More > Google, AI and payment) turns Google sign-in and this assistant on, by pasting a Google Client ID and a Gemini API key.
- Solo technicians are independent and work under nobody. The buyer of a Team plan is its owner, with 5 technicians; of a Business plan, 10.
- Phone number: everyone needs a Bangladeshi mobile number. After a bid is accepted, the customer, technician and owner see each
  other's number on the job page with a "Call" button, not before. Change yours by pressing your name (in the app: More > My account).
- Profile with certificates: "My profile" (technicians). Language: the button at the top. Notifications: the bell.

## Rules about plans
- Customers always use FieldFlow free. Company technicians are covered by their company's plan.
- Solo is for one independent technician. Team and Business are for business owners.
- Only paid, unexpired plans can bid. A plan runs 30 days. After it ends, history stays readable, but new bids, assignments,
  invitations and AI quotes stop until it is renewed.
- A "job" in the limit is a job sent to the account, one they add, or one where their bid went to the customer; each counts once.
- FieldFlow takes no commission on jobs.

## What makes it different (novelty)
1. Bilingual AI quoting: understands Bangla, English and mixed job descriptions.
2. Owner-in-the-loop approval: AI never sends a price without the owner reviewing it.
3. Built for small local businesses: BDT prices, mobile-first work for technicians, GPS-verified arrival, little to set up.

## Business model
B2B SaaS plus B2C: a monthly subscription per business or solo technician, with a free trial; customers use it free.
Segments: individual technicians, small trade businesses, larger teams of up to 10 technicians.
Ideas for later income: AI quote credit packs, a small fee on deposits, add-ons such as branded PDFs, yearly billing.
Costs: AI calls, hosting and database, payment gateway fees, support.
Going to market: free entry plan, Facebook groups and trade communities, referrals, quick onboarding.

## How it is built
- Backend: Python, FastAPI, SQLAlchemy, Alembic; JWT sign-in, hashed passwords, role-based access. API docs at /docs.
- Database: one PostgreSQL database, shared by the website and the app through the same API.
- Website: React, TypeScript, Vite. App: React Native with Expo, for Android.
- AI: Google Gemini API, called only by the backend. Google sign-in: Google Identity. Payments: SSLCommerz sandbox.
- Automated tests check the backend.

## The project
CSE327 Software Engineering course project. Members: Sourav Mazumder and Md Raquib Hassan. Course teacher: Mr. Intisar Tahmid
Naheen (ITN). Method: Agile with sprints and Scrum, MoSCoW priorities, user stories.
Contributions: Md Raquib Hassan: website, backend and database. Sourav Mazumder: mobile app and UI/UX.

## Not available yet (say so honestly)
Quote export as PDF, email and SMS notifications (only the link for a new technician is emailed), notifications while the app is closed, automatic payouts and refunds,
deposits before the work, voice-to-invoice, password reset by email, an iPhone app in the store.

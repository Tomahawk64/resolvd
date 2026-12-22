# Resolvd

**The lead engine for debt-settlement and financial-services BPOs.**

Resolvd is a multi-tenant SaaS CRM. Each company that signs up gets its own isolated
workspace — one **Super Admin**, a number of **Admins** and **Agents** (Openers &
Closers) — with a pipeline, fields, dispositions, branding and currency shaped to its
program. Built for the US / international market; all pricing is in **US dollars**.

Presets included: **Debt Settlement** (default), **Credit Repair**, **Tax Relief**,
**Student Loan**, and **General Sales**. Any of them can be renamed and reshaped.

## Highlights
- **True multi-tenancy** — every query is scoped to one workspace; a customer can never
  see another's leads, team or stats (covered by automated tests).
- **Role boundaries** — Super Admin ▸ Admin ▸ Agents. Openers see only the leads they
  created; Closers see only what's assigned to them.
- **Seat-based packages** — admins and agents are counted and capped separately.
- **Live dashboards** — stat tiles, a 30-day area chart, an outcomes donut, a pipeline
  funnel, lead-source bars and an agent leaderboard, all updating in real time.
- **Pipeline & board** — table and drag-and-drop kanban, custom stages and fields.
- **Lead capture** — manual, CSV import (with duplicate detection), and a branded web
  form you can embed on any site.
- **Compliance** — full activity trail per lead, DNC stages, duplicate flags.
- **Billing** — Razorpay subscriptions in USD, plus a seller (platform) console.

## Tech
React + Vite (frontend) · Node/Express + Socket.IO (API) · MongoDB (Mongoose) ·
JWT auth · Razorpay billing. Single deployable service (the API also serves the built UI).

## Run locally
Needs Node 20+ and MongoDB (local or Atlas).

    npm run setup
    cp .env.example server/.env      # fill in MONGODB_URI and the admin values
    npm run build
    npm start                        # http://localhost:5000

For development with live reload: `npm start` in `server`, and `npm run dev` in `web` (port 3000).

## Go live
1. Create a MongoDB Atlas database; copy its connection string and enable backups.
2. Put this folder in a **private** Git repository.
3. In Render: **New ▸ Blueprint**, pick the repo (`render.yaml`). Any Docker host works too.
4. Fill in the environment values it asks for. Serve over HTTPS only (production assumes it).
5. Sign in with `PLATFORM_ADMIN_EMAIL` to reach your seller console.
6. Point your domain at the service.

Run a single instance: live updates and rate limits are in memory, so scaling past one
instance needs a shared store (Redis) first.

## Taking payments (Razorpay)
Razorpay supports international / USD payments (enable International Payments on your account).
1. Create three monthly **Plans** in the Razorpay dashboard in USD, matching the prices in
   `server/src/plans.js` (Starter $199, Growth $499, Scale $1299).
2. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and the three plan IDs.
3. Add a webhook to `https://YOUR-DOMAIN/api/billing/webhook` with a secret, subscribing to
   `subscription.activated`, `.charged`, `.cancelled`, `.halted`, `.completed`.
4. Complete one payment in **test mode** before switching to live keys.

Without keys, set each customer's plan by hand in the seller console. A customer changes plan
by cancelling and subscribing again.

## Plans & seats
| Plan | Price | Admins | Agents | Leads |
|------|------:|-------:|-------:|------:|
| Starter | $199/mo | 2 | 20 | 15,000 |
| Growth | $499/mo | 5 | 50 | 75,000 |
| Scale | $1,299/mo | 15 | 150 | 400,000 |

Every plan includes one Super Admin. Edit prices and limits in `server/src/plans.js`.

## Roles
| Role | Can |
|------|-----|
| **Super Admin** (buyer) | Everything, including billing and the team |
| **Admin** | Leads, team (not admins), settings, import, export |
| **Opener** (agent) | Add leads; see & update the ones they created |
| **Closer** (agent) | See & work leads assigned to them |
| **Platform Admin** (you, the seller) | Customers, plans, extend/suspend, reset Super-Admin passwords — never customer leads |

## Importing from an older LMS
Sign up as the company, then:

    cd server
    OLD_MONGODB_URI="..." MONGODB_URI="..." npm run import:legacy -- owner@company.com "Organisation name"

Old leads are copied with their original dates and mapped onto the debt-settlement pipeline.
Users and assignments are not copied — create the team, then assign.

## Tests
    npm test     # needs MongoDB on 127.0.0.1:27017; uses its own resolvd_* databases and wipes them

Covers auth, tenant isolation, seat limits, the pipeline, stats, billing signatures and the
seller console.

## Before you sell: not included yet
- **Email**: no verification, invitations, self-service password reset, or follow-up reminders.
- **Legal**: terms of service, privacy & refund policies (Razorpay requires these) and tax invoices.
- **Ops**: error monitoring and backups beyond your database host.

## Contact
studiolast504@gmail.com

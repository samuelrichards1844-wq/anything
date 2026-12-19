# Celeray

Celeray 2.0 is in progress. Everything from Celeray 1 (dashboard, wallet, community, chat,
birthdays, gifts, games, admin) now runs on real data in the new Postgres backend, with the new
phone sign-up in front. Supabase is no longer used.

```
app/, components/, lib/   Next.js frontend (Vercel)
backend/                  Express + Postgres API (Vercel now, Render later)
```

## How it fits together

- The browser only talks to the frontend. Requests to `/backend/*` are proxied to the API
  (`rewrites` in `next.config.ts`, target `BACKEND_URL`), so the session cookie is first-party.
- `backend/` owns accounts: phone + OTP, sessions, profile (name, date of birth, username,
  birthday visibility), one community per member, market role. Schema: `backend/migrations/`.
- `lib/db/` is the data client the pages use, with the same `from().select().eq()`, `rpc()`,
  `storage` and `channel()` calls the old Supabase client had. It sends query plans to the
  backend's **query gateway** (`backend/src/db/gateway.ts`), which turns them into one SQL statement.
  - Browser code runs as the signed-in user: Postgres row-level security
    (`backend/migrations/006_row_security.sql`) decides what each person can read and write,
    and private profile columns (balance, phone, KYC data) are hidden from other users.
  - Server code (API routes, cron) uses `SERVICE_KEY` for admin access, like the old service role.
  - `createServerDbClient()` (`lib/db/server.ts`) is for server pages that act as the signed-in user.
- Schema: `backend/migrations/`. 002 rebuilds the Celeray 1 tables, 003/004 are the Celeray 1
  reward and game migrations unchanged, 005 rebuilds the Celeray 1 database functions
  (wallet, joining communities, birthday contributions and payouts, gifts).
- 2.0 money modules (`backend/migrations/010`–`012`): a double-entry, append-only ledger with
  idempotency keys behind every balance change; wallet pots (Available, Locked in ads, Ajo savings,
  You owe, Owed to you); ajo groups; community collections with receipts and voted withdrawals;
  the P2P loan market (locked-fund ads under a rate cap, anonymous offers, request → approve →
  sign, schedules, repayments with platform and default-pool fees, daily overdue run). All money
  changes run in Postgres functions; the app can only read these tables. Fees and caps live in
  `platform_settings` (placeholders until the open questions in the plan are answered).
  Screens: `/market`, `/market/lend`, `/market/loans`, `/dashboard/community/ajo`,
  `/dashboard/community/contributions`, and the pots on `/dashboard/wallet`.
- Uploaded files (avatars, chat media, voice notes) are stored by the backend (`/storage`).
- Live updates: triggers log changed rows (009) and the browser polls `/db/changes` every 3 s;
  rows are re-read as the user, so access rules still apply. Presence and typing are not live yet.

### What sign-up collects (verification level 0)

Phone number (verified by a 6-digit code), full name as on BVN, date of birth (18+), username,
who can see their birthday, terms acceptance time, optional community, optional market role.

### OTP codes

`OTP_PROVIDER=dev` (the only provider so far): no SMS is sent. The code is printed in the backend
log and returned by the API, and the code screen shows it with a "Use it" button. Add an SMS
provider in `backend/src/lib/otp.ts` (`deliver`) before real users sign up.

## Run locally

Needs [Bun](https://bun.sh).

```bash
bun install && (cd backend && bun install)

# 1. Local Postgres 17 on port 5439 (keep running)
cd backend && bun run db:local

# 2. API on :4000 (new terminal)
cd backend
cp .env.example .env    # set DATABASE_URL=postgres://celeray:celeray@localhost:5439/celeray
                        # AUTH_SECRET=$(openssl rand -hex 32), SERVICE_KEY=$(openssl rand -hex 32)
bun run migrate
bun run dev

# 3. Frontend on :3000 (new terminal, repo root)
cp .env.example .env.local   # BACKEND_URL=http://localhost:4000, SERVICE_KEY = the backend's value
bun run dev
```

Try the money screens locally: `cd backend && bun run seed:dev` adds a demo lender (@adafunds) with
a live loan ad and gives every local account ₦200,000 (local database only).

Access to money features follows the activity tiers, not ID checks: Newcomer (borrow up to ₦50k),
Contributor (₦150k), Reliable (₦300k), Champion (₦450k), Odogwu (₦1M). Members move up by keeping
account health high and staying active (on-time birthday contributions, ajo, dues and loan
repayments, and taking part in their community); health below 50 moves a member down a tier. The
nightly job (`tier_daily_run`, `backend/migrations/013`) reviews everyone; limits and rules live in
`platform_settings` and `tier_rules()`.

Backend tests (need the local database): `cd backend && bun test`. Typecheck: `bun run typecheck`.

## Deploy on Vercel (two projects, same repo)

**Backend project**
1. New Vercel project from this repo, **Root Directory: `backend`**. `backend/vercel.json` does the rest:
   Bun install, migrations as the build step (production deploys only), every path routed to the
   Express app in `api/index.ts`, region `fra1`.
2. Database: create a Neon Postgres (Vercel Marketplace → Neon, or neon.tech), region
   **AWS Frankfurt (eu-central-1)** to sit next to `fra1`. Use the **pooled** connection string.
3. Environment variables: `DATABASE_URL`, `AUTH_SECRET` (`openssl rand -hex 32`), `OTP_PROVIDER=dev`,
   `SERVICE_KEY` (`openssl rand -hex 32`), `FRONTEND_ORIGINS=https://<frontend>.vercel.app`.
4. Deploy, then check `https://<backend>.vercel.app/health`.

**Frontend project**
1. New Vercel project from this repo, Root Directory: repo root (`vercel.json` at the root).
2. Environment variables: `BACKEND_URL=https://<backend>.vercel.app` (no trailing slash; read at
   build time, so redeploy after changing it), `SERVICE_KEY` (same value as the backend),
   `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`, plus the Paystack / VAPID / Prembly keys from `.env.example`.
   The Celeray 1 cron jobs (birthday engine, notifications, penalties) are back in `vercel.json`.

**Moving to Render later:** the backend runs unchanged as a web service: root `backend`,
build `bun install && bun run migrate`, start `bun run start`, same env vars plus `PORT`.
Move the data with `pg_dump` / `pg_restore`, then point the frontend's `BACKEND_URL` at Render.

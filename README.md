# Celeray

Celeray 2.0 is in progress: phone sign-up and log-in run on the new backend; the rest of the
app (dashboard, wallet, community, birthdays, games, admin) still runs on **demo data** until each
module moves over. Supabase is no longer used.

```
app/, components/, lib/   Next.js frontend (Vercel)
backend/                  Express + Postgres API (Vercel now, Render later)
```

## How it fits together

- The browser only talks to the frontend. Requests to `/backend/*` are proxied to the API
  (`rewrites` in `next.config.ts`, target `BACKEND_URL`), so the session cookie is first-party.
- `backend/` owns accounts: phone + OTP, sessions, profile (name, date of birth, username,
  birthday visibility), one community per member, market role. Schema: `backend/migrations/`.
- `lib/demo/` stands in for the old database client with the same `from().select().eq()` shape,
  backed by `lib/demo/fixtures.ts`. The signed-in person's name, username and birthday are copied
  onto the demo profile so the existing screens show them. Demo changes live in memory only.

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
                        # and AUTH_SECRET=$(openssl rand -hex 32)
bun run migrate
bun run dev

# 3. Frontend on :3000 (new terminal, repo root)
cp .env.example .env.local   # BACKEND_URL=http://localhost:4000
bun run dev
```

Backend tests (need the local database): `cd backend && bun test`. Typecheck: `bun run typecheck`.

## Deploy on Vercel (two projects, same repo)

**Backend project**
1. New Vercel project from this repo, **Root Directory: `backend`**. `backend/vercel.json` does the rest:
   Bun install, migrations as the build step (production deploys only), every path routed to the
   Express app in `api/index.ts`, region `fra1`.
2. Database: create a Neon Postgres (Vercel Marketplace → Neon, or neon.tech), region
   **AWS Frankfurt (eu-central-1)** to sit next to `fra1`. Use the **pooled** connection string.
3. Environment variables: `DATABASE_URL`, `AUTH_SECRET` (`openssl rand -hex 32`), `OTP_PROVIDER=dev`.
4. Deploy, then check `https://<backend>.vercel.app/health`.

**Frontend project**
1. New Vercel project from this repo, Root Directory: repo root (`vercel.json` at the root).
2. Environment variable: `BACKEND_URL=https://<backend>.vercel.app` (no trailing slash). It is read
   at build time, so redeploy the frontend after changing it.

**Moving to Render later:** the backend runs unchanged as a web service: root `backend`,
build `bun install && bun run migrate`, start `bun run start`, same env vars plus `PORT`.
Move the data with `pg_dump` / `pg_restore`, then point the frontend's `BACKEND_URL` at Render.

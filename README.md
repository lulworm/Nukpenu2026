# NDC 2026 collation and monitoring

Mobile-first polling-day collation for the NDC National Executive Elections 2026.

Hierarchy from the command structure docs:

- 1 overall coordinator
- 9 cluster agents (4 centres each)
- 36 polling agents (one per centre)

Ballot allocations and delegate counts are seeded from `Docs/REGIONSVOTING CENTRES.pdf` and match national totals: 9,221 delegates, 78/34/30 booklets, 10,250 ballots.

## Stack

- Next.js App Router + TypeScript + Tailwind
- Supabase (Auth, Postgres, RLS, Realtime)

## Roles

| Role | Entry |
|------|-------|
| Polling agent | `/agent` (phone) |
| Cluster agent | `/cluster` (phone) |
| Coordinator | `/coordinator` |
| Admin | `/admin` |
| Monitor / observer | `/monitor` |

Field login uses **agent code + password** (no email typing). Accounts are created by admins/coordinators.

## Database

All collation tables are prefixed with `ec_` (for example `ec_profiles`, `ec_centres`) so they sit safely alongside other apps in the same Supabase project.

## Local setup

1. Copy env and fill Supabase credentials:

```bash
cp .env.local.example .env.local
```

Required keys (publishable + secret work; legacy anon/service_role names also work):

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...   # or SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY=...       # or SUPABASE_SECRET_KEY
NEXT_PUBLIC_ENABLE_ADMIN_SETUP=true
```

2. Apply migrations + seed (local Docker **or** your linked cloud project).

3. First admin: with `NEXT_PUBLIC_ENABLE_ADMIN_SETUP=true` and zero admins in `ec_profiles`, open `/admin` or `/login` — you will be sent to `/setup` to create the first admin. After that, set the flag to `false` if you want to lock setup.

4. Install dependencies and run the app (pnpm):

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Day-of flow

1. Admin creates coordinator, monitors, and optionally agents.
2. Coordinator assigns cluster + polling agents to clusters/centres.
3. Polling agents confirm booklet serials, start voting, tap turnout, file incidents, then submit provisional counts.
4. Cluster agents approve or return submissions (only approved figures enter analytics totals).
5. Monitors watch the live board; export CSV from coordinator/monitor/admin.

## Tests

```bash
pnpm test
```

Covers reconciliation rules and seed checksums against the ballot sheet totals.

## Notes

- Oti and Northern A/B are seeded with a materials shortfall relative to delegates (as on the source sheet); the UI flags this.
- Live turnout is visible up the chain immediately. Analytics results use approved submissions only.
- Locking the election blocks further field writes.

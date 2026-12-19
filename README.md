# CME Pakistan

Study platform for medical students in Pakistan: MCQ bank with per-option
explanations, mock exams, lecture/textbook/revision notes topic-wise, AI
tutor answering only from CME material, syllabus tracker.

**Before coding, read `CLAUDE.md`.** Then `SYSTEM.md`, `ARCHITECTURE.md`,
`DESIGN.md`, and follow `BUILD-ORDER.md` one step at a time.

## Stack

Next.js (App Router, TypeScript) on Vercel · Supabase (Postgres, Auth,
RLS, pgvector) · Cloudflare R2 (private files) · GitHub.
All service accounts are on the CME email. Nothing personal.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill values locally; never commit .env.local
npm run dev
```

Open the local URL printed by Next.js. The app must still boot with AI/R2
settings empty (those features show a clear unavailable state).

## Environment variables

Names only in `.env.example`; real values in `.env.local` (gitignored) and
in Vercel/Supabase dashboards. Groups:

- Site: `NEXT_PUBLIC_SITE_URL`
- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- Cloudflare R2: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY` (server-only), `R2_ENDPOINT`
- AI provider (exactly three settings; model undecided):
  `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`
- Embeddings (separate from answer model): `EMBEDDINGS_API_KEY`,
  `EMBEDDINGS_BASE_URL`, `EMBEDDINGS_MODEL`
- Email (auth/reminders) — **deferred until after the build**, names
  only as placeholders; direct signup must work without it:
  `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASSWORD`, `EMAIL_FROM`
- Contact placeholder: `NEXT_PUBLIC_CME_CONTACT_NUMBER` (added later)

Never put secret keys in `NEXT_PUBLIC_*` variables or commit real values.

## Database

SQL migrations live in `supabase/migrations/`. Apply them to the CME
Supabase project (org: cme-developer-420's Org) in order. RLS is default
deny on every table; see `ARCHITECTURE.md` for schema and security rules.
Seed data is structure only (1st year blocks/modules/subjects) — real
content is uploaded by the team through the admin panel
(simple five-section spec: `ADMIN-PANEL.md`).

## Folder structure (keep for the whole build)

```text
app/                  # Next.js routes: (student), (admin), api/
components/           # shared UI (navy theme tokens)
lib/                  # supabase clients, ai/provider.ts, r2, payments, limits
supabase/migrations/  # SQL schema + RLS + seed structure
public/               # static assets (no premium content here)
```

## Deployment notes

Step-by-step deploy, Vercel variable names, R2 CORS for production and
the pilot checklist: `DEPLOY.md`. Proof scripts: `npm run db:proof`
(`--load` for the 1,200-student sanity run), `npm run test:logic`,
`node scripts/live-step*.mjs` (against the running app, TEST data only).

- Host: Vercel (setup complete 18 Dec 2026). Domain already bought;
  attach after development via
  `NEXT_PUBLIC_SITE_URL` — never hardcode the domain.
- Files: Cloudflare R2 private bucket (Cloudflare work reported done
  18 Dec 2026 night; bucket/token checked at Step 4 per
  `CONNECTIONS.md`; $0 expected inside free tier). Presigned URLs only.
- Paid-tier triggers: Vercel Pro once charging; Supabase Pro on database
  size/backup need; email service, backup location and Sentry decided
  after the build. See `ARCHITECTURE.md`.
- Switching AI provider: change `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`,
  clear the AI cache, re-run `AI-TEST-PACK.md`, then serve students.

## Documentation in this repo

`CLAUDE.md` rules · `SYSTEM.md` behaviour · `ARCHITECTURE.md` stack/schema
· `DESIGN.md` screens · `BUILD-ORDER.md` sequence · `AI-TEST-PACK.md`
model test · `TEAM-DOCUMENT.md` plain-language team version.

Optimization rules live in `OPTIMIZATION.md` (payment screenshot
retention/purge with permanent payment record, storage hygiene, speed,
AI cost, lean database, team time, safety) and are acceptance criteria
in `BUILD-ORDER.md`, not later polish.

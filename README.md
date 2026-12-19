# Clinicals Made Easy (CME Pakistan)

A study platform for medical students in Pakistan. Everything is organised by
topic (Year → Block → Module → Subject → Topic), starting with 1st year MBBS.

What students get in Phase 1:

- **MCQ bank** — QBank, Mock Exams and Quiz Builder, in Tutor and Practice modes.
  Every option is explained, right and wrong. Grading and timers run on the server.
- **Notes** — lecture notes, textbook notes (only the pages for each topic) and
  revision notes, viewed inside the site; there is no download.
- **AI tutor and highlight Ask AI** — answers only from CME material, shows the
  source, and refuses when the answer is not in the notes. Monthly and Yearly
  plans only.
- **Progress** — syllabus tracker, streaks, bookmarks and wrong-answer review.
- **Plans** — Free preview, Monthly and Yearly. Payment is by bank or Easypaisa
  screenshot, checked by the team.
- **Admin panel** at `/admin` — the team uploads and reviews all content there.
  It uses the same login with a server-side role check and MFA.

## Stack

- **App:** Next.js 16 (App Router, TypeScript), hosted on Vercel
- **Database and auth:** Supabase (Postgres, Auth, Row Level Security, pgvector)
- **Files:** Cloudflare R2 (private bucket, presigned URLs only)
- **AI:** any OpenAI-compatible provider, set by three variables. Currently GPT
  Luna through OpenAI, with OpenAI `text-embedding-3-small` for search.

It is one app with one database. There is no separate backend, queue or vector
database.

## Run locally

Requirements: Node.js 20 or newer, and access to the CME Supabase project.

```bash
npm install
cp .env.example .env.local    # then fill in the values; never commit .env.local
npm run dev                   # http://localhost:3000
```

The app still starts with the R2 or AI variables empty. Those features show a
clear "not available yet" message.

### Environment variables

`.env.example` lists every name with no values. Real values go in `.env.local`
(gitignored) and in the Vercel project settings.

| Group | Variables |
| --- | --- |
| Site | `NEXT_PUBLIC_SITE_URL` |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only) |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (server-only) |
| AI answers | `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` |
| AI search | `EMBEDDINGS_API_KEY`, `EMBEDDINGS_BASE_URL`, `EMBEDDINGS_MODEL` |
| Daily clean-up job | `CRON_SECRET` |
| Contact | `NEXT_PUBLIC_CME_CONTACT_NUMBER` (to be added) |
| Email | `SMTP_*`, `EMAIL_FROM` (deferred; signup works without them) |

Never put a secret in a `NEXT_PUBLIC_*` variable.

### Database

The SQL migrations are in `supabase/migrations/` (`0001` to `0018`). Apply them in
order in the Supabase SQL editor. Every table uses Row Level Security, denying
all access by default. The seed contains structure only; real content is
uploaded through the admin panel.

### Checks

```bash
npm run lint
npm run typecheck
npm run build
npm run test:logic             # unit tests for the core rules
npm run db:proof               # schema + security proof on a local Postgres (PGlite)
node scripts/live-step8.mjs    # live checks against the running app (TEST data only)
```

## Project layout

```text
app/                  routes: (auth), (student), (exam), (embed), admin, api
components/           shared UI
lib/                  Supabase clients, AI, R2, payments, limits, progress
supabase/migrations/  schema, RLS policies and seed structure
scripts/              proof and live-check scripts
public/brand/         CME logo files
docs/                 product, design and build documentation
```

## Documentation

`CLAUDE.md` (root) holds the locked decisions and working rules. Start there.
Everything else is in [`docs/`](docs):

| File | What it covers |
| --- | --- |
| [SYSTEM.md](docs/SYSTEM.md) | How every feature behaves: users, plans, limits |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack, database schema, security, AI provider layer |
| [DESIGN.md](docs/DESIGN.md) | Theme, screens, layout, mobile rules |
| [ADMIN-PANEL.md](docs/ADMIN-PANEL.md) | The five-section admin panel |
| [OPTIMIZATION.md](docs/OPTIMIZATION.md) | Storage, speed, AI cost and database rules |
| [CONNECTIONS.md](docs/CONNECTIONS.md) | Connecting Supabase and R2 |
| [DEPLOY.md](docs/DEPLOY.md) | Deploying to Vercel and the pilot checklist |
| [AI-TEST-PACK.md](docs/AI-TEST-PACK.md) | The test any AI model must pass before students use it |
| [FINAL-REPORT.md](docs/FINAL-REPORT.md), [PROGRESS.md](docs/PROGRESS.md) | Build report and what is verified |
| [BUILD-ORDER.md](docs/BUILD-ORDER.md), [PROMPTS.md](docs/PROMPTS.md), [START-HERE.md](docs/START-HERE.md) | How Phase 1 was built |
| [TEAM-DOCUMENT.md](docs/TEAM-DOCUMENT.md) | Plain-language version for the team |
| [PROTOTYPE-REFERENCE.md](docs/PROTOTYPE-REFERENCE.md) | Approved design reference images |

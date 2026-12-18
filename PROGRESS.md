# PROGRESS — CME Pakistan Phase 1 build log

Resume rule: read this file + the master prompt in PROMPTS.md; never redo finished steps.
Step order follows the PROMPTS.md appendix (1 scaffold, 2 schema, 3 auth, 4 admin+R2, 5 student site,
6 MCQ modes, 7 notes viewer+progress, 8 AI, 9 payment, 10 hardening/deploy).

## Step 1 — Scaffold + design shell: PASSED (checkpoint)
- Built: Next.js 16 App Router + TypeScript, navy theme tokens (`app/globals.css`), desktop sidebar +
  mobile bottom navbar (`components/StudentShell.tsx`, `NavLinks.tsx`), text wordmark (`Wordmark.tsx`,
  swappable), placeholder dashboard (`app/(student)/page.tsx`, no dummy content), `/health` page and
  `/api/health`, eslint/prettier, tsconfig. `.env.example`/`.gitignore` already in pack (names only).
- Dependencies: next, react, react-dom (stack locked); dev: typescript 5, eslint 9 + eslint-config-next,
  prettier. No icon/UI library — small inline `Icon.tsx`. No Tailwind (CSS variables tokens).
- Checks run: `tsc --noEmit` clean; `npm run lint` clean; `npm run build` passes; production server
  returns `{"status":"ok"}` on /api/health and renders the dashboard shell with bottom-nav markup.
- Not done: mobile visual check in browser (do at Step 5 with real screens).

## Next: Step 2 — Supabase schema + RLS migrations
Can write all migrations + seed now. Applying them and the RLS proof checks need Supabase keys in
`.env.local` (STOP CONDITION: Faizan pastes NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
SUPABASE_SERVICE_ROLE_KEY, plus DB password/CLI link or SQL-editor paste; turn "Confirm email" OFF).

## Step 2 — Schema + RLS migrations: WRITTEN + PROVEN LOCALLY; live Supabase apply PENDING (needs keys)
- Files: `supabase/migrations/0001..0007_*.sql` (identity/plans/payments/devices/settings; curriculum + seed
  structure only; content; activity; AI/audit/ops; publish rules + audit triggers; RLS + column grants),
  `scripts/db-proof.mjs` (`npm run db:proof`).
- Design notes: RLS enabled on all 37 tables, default privileges revoked for anon/authenticated, students
  get column-limited SELECT only (no is_correct/explanation/r2_key/extracted_text/image key); all student
  writes are server-only (service role). Author != reviewer, option/explanation completeness, public ID
  `CME-1001+` (sequence, never reused/changed), status enum, hide->purge timestamps, append-only audit_log,
  one active laptop + one mobile per student, unique transaction id, are enforced by triggers/indexes
  (fire for service role too). `embedding vector` has no fixed dimension (embeddings model undecided);
  ANN index to be added once chosen.
- Proof run: `npm run db:proof` -> 66 passed, 0 failed (migrations apply; RLS on every table; anon reads
  nothing; free reads only the 10 preview MCQs/2 notes; paid reads all published; expired->free; suspended
  ->free; is_correct/explanation/r2_key/extracted_text not selectable; plan/role/payment/attempt tamper
  refused; author cannot publish own work even via service role; device limit; duplicate txn id; audit).
- LIMITS OF THE PROOF: run on PGlite with a Supabase shim (auth schema, anon/authenticated/service_role),
  NOT on the real project. pgvector was stubbed locally (`create extension vector` untested here).
  Still to do against real Supabase once keys exist: apply migrations, dashboard shows RLS on all tables,
  one real signup -> profile row.
- STOP CONDITION reached for the live part: needs Faizan's values in `.env.local`.

## Step 3 — Auth, signup fields, plans, device limit: PASSED (live, real Supabase)
- Live checks done after Faizan ran 0008 (service_role grants). Live seed verified: 1 year, 3 blocks,
  5 modules, 30 subjects, 0 topics; anon denied on every table tried (`scripts/live-check.mjs`).
- Built: `lib/supabase/{server,admin}.ts`, `proxy.ts` (session refresh + redirect to /login),
  `lib/auth/{device,session,validate}.ts`, `app/(auth)/*` (login/signup/actions), settings page, plan
  chip in shell, `lib/plans.ts` (locked limits).
- Proof: browser signup stored all six fields (+role student) and landed on the Free dashboard;
  `scripts/live-step3-http.mjs` -> 23 passed, 0 failed: 2nd laptop refused; laptop+mobile allowed; 2nd
  mobile/iPad refused; sign-out-old-device flow; old device signed out server-side; DB holds 1+1 devices;
  suspended cannot log in and loses access at once; Free on signup; monthly sub -> Monthly; expired ->
  Free with rows kept; tamper (insert yearly sub, set role, account_status, verified payment) refused.
- Notes: device = httpOnly cookie hash; tablets/iPad count as the mobile slot. Email confirmation is
  OFF (works without email service). Test account `TEST Free Student` still in live DB — delete at end.
- Not yet: rate limits on auth (Step 10), password reset (needs email service, deferred).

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

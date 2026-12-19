# FINAL REPORT — CME Pakistan Phase 1 build

Date: 19 Dec 2026. Built by Claude Code for Faizan. Full step-by-step log
with every check: `PROGRESS.md`. Deploy + pilot steps: `DEPLOY.md`.

**Status:** Steps 1–10 built and proven against the real Supabase project
and R2 bucket, with ONE exception: real-model AI answers through the app
are not yet proven, because the Workers AI free daily quota ran out during
model testing (section 4). Nothing in this report is claimed as tested
unless a check was run and seen to pass.

## 1. What was built, per step

| Step | Built | Proof (run, seen passing) |
|---|---|---|
| 1 Scaffold | Next.js 16 App Router + TS, navy theme, sidebar + mobile bottom nav, `/api/health` | tsc, eslint, build |
| 2 Schema + RLS | 17 migrations (`supabase/migrations/`), RLS default deny on all tables, column grants (no answer keys / R2 keys / extracted text for students), triggers for author ≠ reviewer, public MCQ IDs, device limit, audit | `npm run db:proof` **98/98** (local Postgres + Supabase shim) |
| 3 Auth / plans / devices | Direct signup (name, email, WhatsApp, college, university, year), plans from DB only, 1 laptop + 1 mobile/iPad server-side | `live-step3-http` (see §2) |
| 4 Admin + R2 | `/admin` five sections, MFA + server role check, MCQ editor/import, notes + textbook chapters (one upload, many topics, page ranges), free-preview picker, Check & Publish, Students, Settings, private R2, cleanup cron | `live-step4a`, `live-step4b`, `live-r2-raw` |
| 5 Student site | Dashboard, curriculum tree, topic hub, notes catalogue, search, bookmarks, plans, Talk to a real person, robot | `live-step56` |
| 6 MCQ modes | QBank, Quiz Builder (paid), Mock exams (server timer, autosave, server grading), Tutor layout (palette · MCQ · "Open notes" first), Practice | `live-step56` + browser |
| 7 Notes viewer + progress | In-site pdf.js viewer (no download), textbook slice server-side per topic range, tracker, streak, weak topics, incremental counters | `live-step7`, `test:logic` 15/15, browser desktop + mobile |
| 8 AI layer | Provider via exactly `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL`, plan check first, hybrid retrieval of published material only, exact-match cache, daily soft / monthly hard limits, sources on every answer, refusal, Highlight Ask AI, explain-after-wrong, honest capacity message, Admin Home AI problem status | `live-step8` (stand-in provider), AI-TEST-PACK on 2 real models |
| 9 Payments | Pay page from admin settings, private screenshot, one pending payment, unique transaction ID, admin verify (tick required) / reject (reason required), atomic activation, renewal banner, screenshot purge after retention | `live-step9` **28/28**, db-proof |
| 10 Hardening | Rate limits (0017), log/device/rate-row pruning, load sanity at 1,200 students, a11y basics, cheat test, deploy + pilot docs | §2, §3 |

## 2. Cheat test and security evidence

Fresh full re-run on 19 Dec 2026 against the real Supabase + R2 with the
TEST seed (all PASS):

| Script | Result |
|---|---|
| `npm run db:proof` | 98/98 (+4 with `--load`) |
| `npm run test:logic` | 15/15 |
| `live-step3-http` | 23/23 |
| `live-step4a` | 34/34 |
| `live-step4b` | 12/12 |
| `live-r2-raw` | 7/7 |
| `live-step56` | 33/33 |
| `live-step7` | 17/17 |
| `live-step8` (stand-in provider) | 32/32 |
| `live-step9` | 28/28 |

| Cheat attempt | Result | Evidence (assertion that ran) |
|---|---|---|
| Read answer keys before answering | PASS — blocked | live-step56 "session page payload carries NO answer keys / explanations before answering"; "monthly session payload has no keys"; live-step3-http "API: student cannot read explanations — permission denied for table mcq_options"; db-proof column grants |
| Open paid MCQs on Free | PASS — blocked | live-step56 "free cannot start a paid MCQ by direct link", "free QBank session holds only free-preview MCQs"; live-step3-http "free user (direct API) lists only free-preview MCQs — 10 visible, 10 in preview" |
| Open locked notes / get a file URL | PASS — blocked | live-step7 "free on a paid lecture note: lock card, NO signed URL in the page", "free on textbook notes: locked, no URL"; "API: student cannot read note r2_key" |
| Read the whole textbook chapter | PASS — blocked | live-step7 "slice holds exactly the 2 ticked pages", "chapter not ticked to that topic: 404", "chapter without a topic: 404" |
| Find locked text via search | PASS — blocked | live-step56 "search (free) cannot find locked text" |
| Use AI on Free / AI as general chatbot | PASS — blocked | live-step8 "Free plan: AI locked (zero use), provider never called", "made-up 'highlight' text refused and refunded", hidden source never served |
| Exceed AI limits | PASS — blocked | live-step8 "monthly limit is hard: refused at 200 with reset date, no provider call" |
| Open another student's session | PASS — 404 | live-step56 "another student cannot open someone else's session — 404" |
| Share one account (device limit) | PASS — enforced | live-step3-http "second laptop refused", "second mobile/iPad refused", "exactly 1 laptop + 1 mobile active in DB", "old laptop is signed out server-side" |
| Self-upgrade (insert subscription / verified payment / role) | PASS — refused | live-step3-http "tamper: … permission denied" ×4, "my_plan() still Free after tamper attempts" |
| Reach the admin panel as a student | PASS — 404 | live-step4a "student on /admin… is refused (404)" ×7; live-step9 "student opening the admin payment page gets 404" |
| Admin without MFA | PASS — sent to MFA | live-step4a "admin without MFA is sent to /admin/mfa" |
| Payment fraud: reuse a transaction ID | PASS — refused | live-step9 "same transaction ID (any case/spaces) refused for another student" |
| Payment fraud: plan from a screenshot alone | PASS — no | live-step9 "submitting does NOT activate the plan", "verify without ticking 'checked the receiving account' is refused" |
| Payment fraud: activate twice | PASS — no | live-step9 "verifying again cannot activate twice"; db-proof "verify twice cannot activate twice" |
| Read someone's payment screenshot | PASS — blocked | live-step9 "screenshot cannot be fetched without a signed link — 400", "student API cannot read screenshot keys" |
| Brute-force login / spam signups / AI bursts | Built, unit-proven | db-proof "rate_hit allows up to the limit then refuses"; live wiring active once 0017 is applied (fails open until then — seen in the server log) |

Accessibility basics (browser, signed-in Monthly TEST account): 14 student
pages each have one `h1`, no unnamed buttons/links, no unlabelled fields,
no images without alt; `lang="en"`; focus-visible styles; reduced-motion
respected. Mobile 375 px checked for dashboard, runner, reader, plans.

## 3. Load sanity (1,000–1,200 students)

`node scripts/db-proof.mjs --load`: 1,200 TEST students × 100 attempts =
120,000 rows. Per-student queries (recent attempts, seen/wrong pools,
session attempts) use indexes, ~1–1.5 ms each. Attempts cost ≈ 284 bytes
each incl. indexes → ≈ 490 MB/month at 1,200 students × 50 MCQs/day:
fine for the pilot, Supabase Pro needed before full scale (free DB = 500 MB).
Analytics read incremental counters, never scan attempts. Operational
logs (30 days), rate-limit rows (1 day) and signed-out devices (90 days)
are pruned nightly; audit, payment and attempt history are never pruned.

## 4. NOT verified (Workers AI quota) — run after 00:00 UTC

1. `node scripts/live-step8.mjs --real @cf/qwen/qwen3.8-27b @cf/openai/gpt-oss-120b`
2. `node scripts/ai-test-pack.mjs --model @cf/google/gemma-4-26b-a4b-it` (Gemma 4 26B not tested at all)
3. A real Ask AI answer in the browser.
4. The capacity message against real Cloudflare (proven only with the stand-in provider returning 429).

Model pick so far (`ai-test-results/COMPARISON.md`): **`@cf/qwen/qwen3.8-27b`**
on answer quality (stays inside the material; gpt-oss-120b added outside
facts in ~6/20 answers). Cost ≈ 201 neurons/question ≈ 49 questions/day
on the free allocation → Workers Paid needed for the pilot. Final choice
stays to-confirm until the runs above pass.

## 5. How to run

```
npm install
npm run dev              # http://localhost:3000
npm run typecheck && npm run lint && npm run build
npm run db:proof         # schema/RLS proof (add -- --load for load sanity)
npm run test:logic
node scripts/live-seed.mjs        # TEST dataset (down = remove)
node scripts/live-step<N>.mjs     # live proofs against the running app
```

## 6. Environment variable names (values only in .env.local / Vercel)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ENDPOINT`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `AI_API_KEY`, `AI_BASE_URL`,
`AI_MODEL`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`,
`NEXT_PUBLIC_CME_CONTACT_NUMBER`; optional `EMBEDDINGS_API_KEY`,
`EMBEDDINGS_BASE_URL`, `EMBEDDINGS_MODEL`; deferred `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`. Test scripts also
read `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` (mapped onto the
three AI settings in-process only; app code never reads them).

**The app itself has no AI configured yet**: set the three AI settings in
`.env.local` and Vercel (see `DEPLOY.md`).

## 7. Faizan's actions

1. Run `supabase/migrations/0017_rate_limits.sql` in the SQL editor (until
   then the rate limiter allows everything and logs an error).
2. Supabase Auth → Rate Limits: raise sign-in/sign-up limits (calls come
   from Vercel's server IPs).
3. After 00:00 UTC: the three AI runs in §4.
4. Set the three AI settings; add the production origin to R2 CORS.
5. Before real content: `select setval('mcq_public_seq', 1001, false);`
   so the first real MCQ is CME-1001.
6. After the AI proof in §4: `node scripts/live-seed.mjs down` (removes
   the TEST seed — 4 topics, 18 MCQs, 4 notes, 1 chapter, 1 mock, R2
   objects), then delete the six `cme.seed.*` TEST accounts in Supabase →
   Auth, then step 5. The seed is kept until then because the real-AI
   proof uses it. Already cleaned on 19 Dec: all `cme.live.*` /
   `cme.test.*` accounts deleted; no payments left; TEST site settings
   restored to empty.

## 8. Deferred (placeholders only, decide before pilot / public announcement)

Email service (verification, password reset, expiry reminders — in-app
renewal banner meanwhile), backup location + restore test (Admin Home
shows "Last backup: Not set up yet"), error service (Sentry), final logo
(text wordmark is swappable), domain attach, final AI model.

## 9. Defaults to confirm (labelled in code)

- AI answer-length rule + prompt `v2-to-confirm`.
- "Daily limit soft": past the daily number the student may continue with
  a notice; the monthly number is the hard stop.
- Renewal banner: Yearly 30 days before end (locked), Monthly 7 days (default).
- Payment screenshot retention 30 days.
- Rate limits: login 10 / 15 min per email, signup 5 / hour per IP, AI 8 /
  minute per student, 60 new practice sessions / hour, 5 payment
  submissions / hour.
- Free bookmark limit (site setting), mock defaults per mock.

## 10. Known limitations

- No password reset until an email service is chosen (Talk to a real
  person meanwhile; admin can help).
- pgvector meaning search is off until `EMBEDDINGS_*` are set; retrieval is
  keyword-only and was proven that way.
- The rate limiter is fixed-window and fails open if the database check
  errors (a DB hiccup never locks students out).
- db-proof runs on PGlite with a Supabase shim; the same rules were then
  proven live through the app by the live-step scripts.

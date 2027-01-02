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

## Step 4 — Admin panel + R2: BUILT; non-R2 proof PASSED live; R2 proof PENDING (needs R2 keys)
- Built (all under `/admin`, five sections): MFA (Supabase TOTP) gate + server-side role check on every
  page/action (`lib/auth/admin.ts`; students/unknown roles get 404), Home (attention list, Database/R2/AI
  status, last backup "Not set up yet", run clean-up), Content (structure + topics + learning objectives,
  MCQ editor/list/ID search/Excel+CSV import, lecture/revision notes, textbook chapters with one upload +
  per-topic page range ticks, mock exams, free-preview picker, Removed list), Check & Publish (queue,
  publish/send back, edits-as-new-version, batch approve after spot checks), Students (list/search,
  signup details, devices reset, suspend, manual grant, support notes, reports), Settings (Talk number,
  bank/Easypaisa, roles, activity log). Libs: `lib/r2.ts`, `lib/pdf.ts` (text-layer extraction, no OCR,
  page slicing), `lib/admin/{images,import,publish,purge,cleanup}.ts`, `/api/cron/cleanup` + `vercel.json`.
- Proof: `node scripts/live-step4a.mjs` (real Supabase, dev server, TEST accounts) -> 34 passed, 0 failed:
  student refused on all admin URLs (404, no admin content); admin w/o MFA -> /admin/mfa; with TOTP ->
  Home; author blocked from Students/Settings/Check; author sees no Publish on own work; reviewer
  publishes -> permanent ID `CME-####`; edit of published MCQ waits, old text stays, ID same, version+1;
  import flags duplicate/missing topic/missing explanation; settings + plan grant + suspend audited.
- STILL TO PROVE (needs R2 env in .env.local): PDF upload -> R2 object + notes row; free refused before
  presign; paid opens; signed URL expiry + unsigned URL error; delete -> hidden at once -> purge after
  grace; replaced MCQ image deletes old object; chapter range shows only its pages (viewer is Step 7);
  image-only PDF flagged.
- ACTION for Faizan: run migration `0009_audit_actor_no_fk.sql` (lets test accounts be deleted; 5 TEST
  admin accounts are kept until then). First real superadmin: sign up on the site, then
  `node scripts/make-admin.mjs <email> superadmin`. Public ID sequence: test publish consumed CME-1001;
  reset to 1001 before real content via `select setval('mcq_public_seq', 1001, false)` (no real MCQ
  has used an ID yet).
- Payments tab in Students is built in Step 9 (payment flow).

## Steps 5 + 6 (code written, build/lint/typecheck pass; live proof PENDING migrations 0009–0011)
- Step 5 (student core): dashboard (continue/ring %/streak/tracker), `/browse` block→module→subject→topic,
  topic hub (`/topic/[id]`: objectives, MCQ entry, lecture/textbook/revision lists with lock chips, mark notes
  done, bookmark), `/notes` (textbook/lecture/revision), `/search` (titles for locked, text only for readable),
  `/bookmarks` (free limit from settings), `/plans`, `/contact` (placeholder when no number), floating robot
  (locked on Free -> /plans). Libs: `lib/student/{catalog,progress,progress-write,actions}.ts`, `lib/time.ts`.
  Migration `0010_student_catalog.sql` adds `catalog_counts()`, `notes_catalog()`, `search_content()`.
  Decision (flag in report): a resource type that does not exist yet ("coming soon") does not block topic
  completion; a topic with nothing published cannot complete.
- Step 6 (MCQ modes): `/qbank` (+ start/review/retry routes), `/quiz-builder` (paid, cross-module tree, count/
  mode/pool), `/mocks` + `/mock/[id]` (server deadline, autosave, auto-grade after deadline, results),
  `/session/[id]` + result. Runner (`app/(exam)/Runner.tsx`): LEFT palette (answered/correct/wrong/flag/
  bookmark states) | MIDDLE MCQ + per-option explanations only after selecting | RIGHT "Open notes" button
  first, Lecture|Textbook panel only after click; mobile Question/Palette/Notes tabs; MCQ ID shown; assisted
  recorded when notes are opened before answering. Keys never in the page payload: `loadKeys` is called
  only after a submitted answer (tutor) or finished session/mock. Attempts are lean rows.
- Notes panel iframes `/read/topic/[topicId]?kind=..&embed=1` and note links go to `/read/note/[id]`,
  `/read/chapter/[id]?topic=` — the reader is Step 7 (needs R2).
- NEEDS FAIZAN: paste `supabase/paste-0009-to-0011.sql` into Supabase SQL Editor (0009 audit FK, 0010 catalog
  functions, 0011 progress counters), then fill the R2_* values in `.env.local` (see CONNECTIONS.md).

## Step 4 R2 live proof (19 Dec 2026)
- `scripts/live-r2-raw.mjs`: 7/7 PASS (bucket reachable, unsigned URL refused, signed URL works then expires
  after 2s with 403, tampered expiry refused, delete removes object).
- `scripts/live-step4b.mjs`: 9/12 PASS — upload -> R2 object + row + text extracted; image-only PDF flagged
  (no OCR); chapter range beyond page count refused; chapter ticked with page range; MCQ picture stored as
  compressed webp and replaced picture's old object deleted; Admin Home shows R2 Connected.
  3 FAIL, root cause found: the live `enforce_publish_rules` trigger is an older draft that reads
  `old.public_id` on notes/chapters, so any UPDATE of notes/textbook_chapters fails live.
  Fix: `supabase/migrations/0012_publish_rules_fix.sql` (needs running in SQL Editor). Also hardened
  `replaceFile` so a failed DB update no longer deletes the old object (would have left a dangling key).
- `.env.local` has no `CRON_SECRET` line yet (all R2 names present and non-empty).
- After 0012 ran live: `scripts/live-step4b.mjs` 12/12 PASS (replace deletes old object; remove hides +
  purge date; clean-up purges after grace, row kept). Cron route: no auth 401, wrong 401, correct 200
  (fixed: proxy sent /api/cron to /login; now public, protected by its own CRON_SECRET bearer check).

## Steps 5–6 live proof (19 Dec 2026)
- TEST dataset: `node scripts/live-seed.mjs` (4 TEST topics, 18 MCQs, 4 notes, 1 chapter, 1 mock, free/
  monthly/yearly TEST students); `node scripts/live-seed.mjs down` removes everything incl. R2 objects.
- Found live: Supabase API refuses DELETE/UPDATE without WHERE -> `set_free_preview` failed.
  Fix: `supabase/migrations/0013_free_preview_where.sql` (NEEDS RUNNING). Seed works around it meanwhile.
- `scripts/live-step56.mjs` 33/33 PASS: free sees only preview MCQs/notes, locks shown; topic hub never ships
  note text/R2 keys; search shows text snippets only from readable notes; session/page payloads carry no keys
  or explanations; paid MCQ by direct link refused for free; other student's session 404; Quiz Builder +
  mocks locked for free; topic/block sessions (block spans subjects); direct API with student JWT: no
  is_correct/explanation/r2_key, no locked rows, no direct session/attempt writes.
- Browser (monthly): device limit prompt + "sign out other laptop" works; tutor: explanations for every
  option only after selecting, wrong red/right green, palette cell turns red; mock: answer autosaved,
  reload restores answer + server remaining time and resumes at next question; deadline passes -> auto
  submitted and graded server-side with review.

## Design pass vs V4 (19 Dec 2026) — no backend logic changed
- Inter via next/font (built in, no new dependency); rebuilt tokens: card depth (shadow + hover lift), blue
  primary action, teal progress, ok/danger/warn colour meaning, subject colours, sticky blurred top bar.
- Student: real top-bar search form; sidebar plan card (AI/day from PLAN_CONFIG) + avatar block; Free
  preview strip; illustrated doctor robot (lock badge on Free -> Plans; not rendered in exam layout).
  Dashboard: date eyebrow, greeting, hero (path, counts, Resume, ECG line, ring with syllabus %), streak
  days with checks + Today ring, tracker, Browse-by-subject for the current module. "Start here" now picks
  curriculum order (Free: topic of the first preview MCQ). Topic hub: V4 two-column (Notes groups with icon
  tiles | Topic MCQs + Completion checklist). Curriculum, block, MCQ Bank, Plans (V4 cards, AI limit bars,
  how-payment-works steps; no undecided promises), results stat cards, mocks.
- Runner (corrected tutor reference): sticky 60px bar (mode tag, timer pill, low-time red in mocks),
  palette header + progress + legend + tally, question card with chip + ID, lettered options, ✓/✗ icons,
  outcome banner; Notes panel empty state. Mobile: Previous/Next on one row; Question/Palette/Notes tabs.
  Fixed mock header that stretched to 176px (grid rows).
- Admin: KPI cards with icon tiles, status strip with dots, teal active nav + icons, avatar block.
- Bug found + fixed during pass: admin MFA page failed for anyone who reloaded it before finishing
  (listFactors().totp omits unverified factors, so stale ones were never removed) and dev double effects
  raced; now cleans `all` unverified TOTP factors and enrols once per page load.
- Checked desktop 1440 + mobile 375: dashboard (paid/free), topic hub, runner (question/palette/answered),
  plans, curriculum, MCQ bank, notes, mocks, quiz builder, admin home/content/students. Step 5/6 suite 33/33
  after the pass. Build/lint/typecheck pass.

## Step 7 — Notes PDF viewer + progress: BUILT; server proof PASSED live; browser viewer PENDING R2 CORS (account action)
- Reader: `lib/student/reader.ts`, `components/PdfViewer.tsx` (new dep `pdfjs-dist` — in-site viewer with text layer; no download control, context menu off), `app/(student)/read/{note,chapter}/[id]`, Tutor notes panel `app/(embed)/read/topic/[topicId]`.
  Access is checked with the student's own RLS client first; only then does the server sign a 300 s R2 URL. Textbook notes are sliced server-side to the topic's page range (`derived/<chapter>/<topic>-<from>-<to>-<ver>.pdf`); the chapter URL never reaches the browser.
- `scripts/live-step7.mjs` → **17/17 PASS**: free preview lecture opens (3 pages); paid lecture/revision/textbook locked for Free with no URL in HTML; Monthly textbook = 2-page slice starting at page 2, Topic Two = pages 5–6; un-ticked topic and missing topic → 404; tampered/unsigned URL refused; embed panel lecture + textbook OK, Free embed textbook locked; `notes_opened` recorded.
- Analytics `app/(student)/analytics/page.tsx`: totals (syllabus %, attempts, accuracy, streak), today's activity, syllabus tracker tree block → module → subject → topic, weak topics (≥5 distinct questions, <60 % on latest attempt; paid — locked chip on Free). Checked in browser at 1440 and 375.
- `npm run test:logic` (`scripts/logic-test.mjs`, Node built-in runner, no new dep) → **7/7 PASS**: notes AND MCQs rule, coming-soon type does not block, empty topic never done, rollups, PKT midnight/month flip, streak (today-not-yet-active, gaps, best), weak-topic rule.
- tsc clean, eslint clean, `next build` ✓.
- PENDING (Faizan): R2 bucket CORS rule so the browser can fetch signed URLs (pdf.js) — until then the viewer shows "could not load". Migration `0013_free_preview_where.sql` still to run.

## Step 8 — AI layer: BUILT; local proofs PASSED; live proof READY (`scripts/live-step8.mjs`) — needs migrations 0014 + 0015 applied
- `lib/ai/provider.ts` — the only provider code; exactly three settings `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` (OpenAI-compatible `/chat/completions`); empty → "AI not configured" (students: "not available yet", site unaffected). Bounded timeout + retries on 429/5xx, per-instance queue (Yearly before Monthly). Optional `EMBEDDINGS_*` for meaning search; without it retrieval is keyword-only.
- `lib/ai/chunks.ts` — passages built at publish (`check/actions.ts`, `lib/admin/publish.ts`) from the PDF text layer; textbook chapters only inside each ticked topic's page range; cron self-heals missing/old passages (`indexMissing` in `runCleanup`).
- `supabase/migrations/0015_ai_retrieval_usage.sql` — `ai_retrieve` (hybrid keyword + pgvector, RRF; published sources of active topics at current version only), `ai_take` (atomic; monthly HARD cap, advisory lock), `ai_refund`, `indexed_sources`; all service-role only.
- `lib/ai/prompt.ts` — AI-TEST-PACK system prompt (answer shape marked **to-confirm**), refusal "Ye CME material mein nahi mila.", modes normal/short/detail/exam, SOURCES line parsing, exact-match cache key (normalised question + context + source ids/versions + language + model + prompt version + entitlement scope).
- `lib/ai/tutor.ts` + `lib/ai/actions.ts` — plan check FIRST (Free = zero, before retrieval/cache) → monthly cap → retrieval/verified highlight → exact cache (no queue, still counts) → provider → sources on every answer; provider failure refunds the count. Highlight Ask AI accepts only text that really is in the published source (textbook: inside the topic range) and saves it to `highlights`. Explain-after-wrong only for an MCQ the student already answered in that session.
- UI: `/tutor` (Free = locked card, no sample), robot opens the "CME Doctor" drawer on paid plans (`components/RobotChat.tsx`, `components/TutorChat.tsx`: usage strip, answer cards with sources, amber "Not in CME material"), "Explain my mistake with AI" in Tutor mode after a wrong answer. Checked in browser: Free lock; Monthly drawer shows counter + "not available yet" with AI unset.
- Daily limit "soft" implemented as: past the daily number the student may continue (notice shown), monthly cap is the hard stop — **to-confirm** (docs say soft/hard without defining soft).
- `npm run test:logic` → **15/15 PASS** (adds: hyper/hypo never share a cache key, key covers sources/version/model/mode/scope, tsquery-safe terms, Roman Urdu detection, SOURCES parsing + refusal, prompt rules, highlight matching, chunking). `npm run db:proof` → **82/82 PASS** (adds: students cannot execute AI/counter functions, monthly cap hard, refund, own-usage RLS, atomic topic counters).
- Migration `0014_topic_attempt_counters.sql` — per-topic attempts/correct counters updated atomically (`bump_topic_attempts`), analytics reads them (no attempt scans, OPTIMIZATION §5). **MCQ answering needs 0014 applied live.**

## Step 9 — Payments: BUILT; local proofs PASSED; live proof READY (`scripts/live-step9.mjs`) — needs migration 0016 applied
- Student: `/plans/pay?plan=` (`app/(student)/plans/pay/{page,actions}.ts(x)`) — amount from `PLAN_CONFIG`, bank/Easypaisa details from site settings (empty → "Payment details coming soon" + Talk to a real person; nothing invented), method + transaction ID + screenshot. Screenshot compressed to WebP, stored privately at `payments/<student>/…` in R2; failed save deletes the upload (no orphans). One pending payment at a time; duplicate transaction ID (any case/spaces) refused with a plain message. Submitting never activates a plan.
- `/plans` shows: sent confirmation, "Pending verification", rejection reason + Try again, "active until" date. Renewal banner in the student shell when a plan nears its end (Yearly ≤ 30 days; Monthly ≤ 7 days — default, to-confirm).
- Admin → Students → **Payments to check** (Home KPI links there): queue + recently decided (who/when); payment page shows the screenshot through a 5-minute signed link side by side with amount, method, receiving account and transaction ID; **Verified — activate plan** requires ticking "I found it in the receiving account"; **Reject** requires the reason the student sees.
- `supabase/migrations/0016_payment_decisions.sql` — `verify_payment` (row lock; decide once; activates exactly one subscription; same-plan early renewal stacks after the current end; sets screenshot retention), `reject_payment` (reason required). Service role only; payments/subscriptions audit triggers record who/when.
- Retention: `payment_screenshot_retention_days` site setting (default 30, to-confirm); nightly cleanup deletes the R2 object and clears the key, payment row kept forever. Cleanup also counts Yearly expiry reminders due at 30/7/1 days (email sending deferred — in-app banner is the reminder until then).
- `npm run db:proof` → **93/93 PASS** (adds: students cannot run verify, verify activates once, already-verified refused, 1-year period, retention + verifier set, renewal stacks, reject needs reason, decisions audited, screenshot key hidden from students). tsc/eslint/build clean. Browser: pay page "coming soon" state, Plans "active until".

## Step 8 — live proof + model test (19 Dec 2026)
- Migrations 0013–0016 applied by Faizan (verified: counters column, AI functions, payment functions present).
- `node scripts/live-step8.mjs` → **30/30 PASS** against the real database (local stand-in provider via the three settings): indexing by page/topic range; Free locked with zero use; empty settings → "not available", nothing counted; grounded answer + source link; only the three settings used; exact cache hit still counts; hyper/hypo not cached; refusal with no sources; hidden source never served; highlight verified/saved, made-up text refused + refunded, textbook range enforced; daily soft / monthly hard; model swap; bounded 429 retry; explain-after-wrong; messages stored; usage counter.
- Model test (`scripts/ai-test-pack.mjs`, results + comparison in `ai-test-results/`): `@cf/qwen/qwen3-30b-a3b-fp8` is retired (HTTP 410). qwen3.8-27b vs gpt-oss-120b → **qwen3.8-27b picked on quality** (stays inside the material; gpt-oss adds outside facts). Cost: ≈ 201 neurons/question ≈ 49 questions/day on the free allocation.
- Real-model run of live-step8 (`--real @cf/qwen/qwen3.8-27b @cf/openai/gpt-oss-120b`): **blocked** — Cloudflare 4006 "daily free allocation of 10,000 neurons used up" (by today's test-pack runs). Resets 00:00 UTC; rerun then.
- Fixes from the real calls: token ceilings for reasoning models, cut-off answers refused + refunded, timeouts not retried, honest capacity message, AI provider problems → Admin Home "AI: Problem", prompt v2 (doctor rule, one-line rule, facts-only rule), more question words in the keyword stop-list.

## Step 9 — live proof (19 Dec 2026)
- `node scripts/live-step9.mjs` → **28/28 PASS** on the real database + R2: "coming soon" with empty details; details shown when set; invalid transaction ID refused; submit → pending, plan NOT active; duplicate transaction ID refused with no orphan upload; students cannot read screenshot keys; student gets 404 on the admin payment page; unsigned R2 URL refused; admin queue lists it; signed screenshot loads; verify refused without the "found it" tick; verify activates Yearly; audit rows written; no double activation; "active until" shown; reject with reason → student sees reason + Try again; cleanup purges the R2 screenshots while the payment records stay. TEST site settings restored afterwards.

## Browser checks — notes viewer (19 Dec 2026, R2 CORS live)
- Bug found + fixed (`components/PdfViewer.tsx`): page 1 sometimes never painted (dev double-effect + cancelled flag + changing callback). Each page now renders once (`data-state`), and a failed page shows "Page N did not load — try again" instead of staying blank.
- Desktop (Monthly TEST account): lecture note renders with a selectable text layer; selecting text shows "Ask AI about this" → `/tutor?ask=…&from=note:<id>` → highlight card shown; with the AI settings unset on the dev server the tutor says "not available yet" (no AI call made).
- Textbook slice for Topic One shows only "Page 2" and "Page 3" (server-side slice).
- Mobile 375×812: all 3 pages of the lecture note rendered (`data-state=done`) within ~3 s; screenshot taken.

## NOT VERIFIED — blocked by the Workers AI free daily quota (19 Dec 2026)
The free 10,000-neuron allocation was used up by the model test runs. Nothing below is claimed as tested; each runs after the 00:00 UTC reset:
1. `node scripts/live-step8.mjs --real @cf/qwen/qwen3.8-27b @cf/openai/gpt-oss-120b` — real answers through the app (grounded answer + sources, refusal, exact cache hit with a real provider, model swap via the three settings, real explain-after-wrong). The 30/30 live-step8 pass used the local stand-in provider, not a real model.
2. `node scripts/ai-test-pack.mjs --model @cf/google/gemma-4-26b-a4b-it` — Gemma 4 26B has not been tested at all; the comparison in `ai-test-results/COMPARISON.md` covers only qwen3.8-27b and gpt-oss-120b.
3. A real Ask AI answer in the browser (only the hand-off and the "not available yet" state were seen).
4. The honest capacity message ("…reached its capacity for now… not counted") and Admin Home "AI: Problem" have not been seen live: the code was written after the quota ran out, from the real 4006 error body. Logic is covered by code review only.
5. The final model choice stays **to-confirm** until 1–3 pass.

## Step 10 — Hardening, pilot readiness: DONE (19 Dec 2026) — real-AI items above still open
- Rate limits: `supabase/migrations/0017_rate_limits.sql` (`rate_hits` table, RLS on, no policies; `rate_hit()` service-role only) + `allowRate`/`RATE_LIMITS` in `lib/auth/session.ts` — login 10/15 min per email, signup 5/hour per IP, AI 8/min per student (ask + explain), 60 new practice sessions/hour, 5 payment submissions/hour (defaults, to-confirm). Fails open on a DB error. **0017 NEEDS RUNNING** — until then the server log shows "rate_hit failed … schema cache" and nothing is limited (seen live, logins unaffected).
- Pruning (`lib/admin/cleanup.ts`): ops_log 30 days (existing), rate-limit rows after 1 day, signed-out devices after 90 days. Audit, payments, attempts never pruned.
- Load sanity: `node scripts/db-proof.mjs --load` → 1,200 TEST students × 100 attempts = 120,000 rows; per-student recent/pool/session queries use indexes (~1–1.5 ms); ≈ 284 bytes/attempt incl. indexes ≈ 490 MB/month at 1,200 × 50 MCQs/day → Supabase Pro before full scale. db-proof 98/98 (+4 load checks).
- Cheat test + full live re-run on a fresh seed: 3-http 23/23, 4a 34/34, 4b 12/12, r2-raw 7/7, 56 33/33, 7 17/17, 8 32/32 (stand-in provider; adds "provider keeps refusing → honest capacity message, not counted" and "AI: Problem on Admin Home"), 9 28/28. Table with evidence in `FINAL-REPORT.md` §2.
- Test-script bugs found + fixed during the re-run (no app change): 4a/4b teardowns deleted the shared TEST seed (`TEST%` patterns) → scoped to their own items; 3-http revoked every device in the database and looked its user up by a now-shared display name → own account only; stale "no MCQs published yet" assertion → "only free-preview MCQs"; live-step8 explain test made self-contained; React `<!-- -->` separators stripped in 4a.
- Accessibility (browser, Monthly TEST): 14 student pages — one h1 each, no unnamed buttons/links, no unlabelled fields, no images without alt. Settings shows account, plan validity and devices; Talk to a real person shows "coming soon" with no number set.
- Dev server crashed once after 4 h (Windows 0xC0000409, ~1 GB) — restarted; not an app error.
- Docs: `DEPLOY.md` (Supabase steps incl. 0017 + auth rate limits, R2 CORS production origin, Vercel variable names, the three AI settings for Workers AI, cron, first admin, pilot checklist), README links it, `FINAL-REPORT.md`.
- Cleanup: all `cme.live.*` / `cme.test.*` accounts deleted (one needed its `site_settings.updated_by` cleared; 4a teardown now does that). TEST seed + six `cme.seed.*` accounts KEPT for the post-reset real-AI proof; removal steps in FINAL-REPORT §7.

## BUILD STATUS: COMPLETE for Phase 1 — real-AI checks verified with GPT Luna on 19 Dec 2026 (see the last section)

## 19 Dec 2026 (later) — language rule, GPT Luna via OpenAI, Workers AI removed, Free-data audit
- Migration 0017 applied live by Faizan → rate limiter enforced; proven live: live-step3-http "11th login attempt in 15 minutes is refused with a clear message". Test scripts reset only the TEST accounts' login counters before running.
- Language rule (`lib/ai/prompt.ts`, prompt `v3-to-confirm`): reply in the question's language and script — English / Roman Urdu / Urdu script, medical terms in English. Refusal and see-a-doctor sentences in all three (`REFUSALS`, `SEE_DOCTOR`); `detectLanguage` now knows Urdu script; nothing-retrieved refusal uses the question's language; cache key already includes language. `AI-TEST-PACK.md` updated: language checked on every answer + 2 language questions (21 Urdu script, 22 English), pass needs all answers in the right language. `scripts/ai-test-pack.mjs` auto-checks language.
- Model decided: GPT Luna via OpenAI direct. ID checked on OpenAI's docs: `gpt-6-luna` (Chat Completions supported; reasoning effort none…max, default medium). `.env.local` needs `AI_BASE_URL=https://api.openai.com/v1`, `AI_MODEL=gpt-6-luna`, `AI_API_KEY` (Faizan). Provider (`lib/ai/provider.ts`) now sends `reasoning_effort: "low"` + `max_completion_tokens`, no temperature (reasoning models reject sampling fields); a model that rejects `reasoning_effort` is retried once without it, so swapping the three settings still needs no code change.
- Workers AI removed: CLOUDFLARE_*/WORKERS_AI_MODEL mapping and neuron metering gone from `scripts/ai-test-pack.mjs` (now token metering) and `scripts/live-step8.mjs` (`--real` reads only the three AI settings); app code never had any. `.env.local` still contains the three Cloudflare lines (names checked only) — Faizan to delete them; R2 uses `R2_*` only. Qwen pick + Gemma test dropped; `ai-test-results/COMPARISON.md` marked superseded. CLAUDE.md, `.env.example`, DEPLOY.md updated with the decision.
- Free-data audit: Free attempt rows ARE shown (wrong-answer review + retry, QBank wrong pool, dashboard Continue) and the progress counters need them to tell new MCQs from repeats → per the given condition nothing was changed. Saving would have been ≈ 6.5 MB total (typical) to ≈ 33 MB (heavy) at 1,200 Free students vs ≈ 490 MB/month for paid. Details: FINAL-REPORT §3.
- Checks: tsc, eslint, build clean; test:logic 15/15; db-proof 98/98; live: 3-http 24/24, 4a 34/34, 4b 12/12, r2-raw 7/7, 56 33/33, 7 17/17, 8 35/35 (stand-in; adds refusal language ×3, reasoning effort low / no temperature, reasoning_effort fallback), 9 28/28.
- NOT VERIFIED (waiting for the OpenAI key): Luna AI-TEST-PACK run, `live-step8 --real`, a real Ask AI answer in the browser. The earlier Workers AI "NOT VERIFIED" list above is superseded by these.

## 19 Dec 2026 (later) — embeddings via OpenAI text-embedding-3-small
- Dimension: OpenAI docs — text-embedding-3-small default length is 1536. Schema had `embedding vector` with no fixed size and no ANN index. Live check: 4 TEST passages, 0 embeddings stored.
- `supabase/migrations/0018_embedding_dims.sql` (NEEDS RUNNING, before filling EMBEDDINGS_*): refuses to run if any stored embedding is not 1536; column → `vector(1536)`; HNSW cosine index + `topic_id` index; `ai_retrieve` meaning search now index-friendly (topic question = that topic's passages; all-topics = 100 nearest from the index, then the same visibility rules); a query vector of another size is ignored, keyword still answers.
- `lib/ai/chunks.ts`: `embedMissing()` backfills passages saved without an embedding (all content indexed before embeddings were set up); run by the nightly clean-up (`aiEmbedded` in the report; failures → Admin Home clean-up problems). If the DB refuses a vector, passages are saved keyword-only instead of failing the publish.
- Checks: db-proof 103/103 (adds 4 retrieval checks after 0018 on the local stand-in — real pgvector distances + HNSW not provable there), tsc/eslint/build clean, test:logic 15/15, live-step8 35/35 (live DB still on 0015).
- `.env.local` (names only): AI_* and EMBEDDINGS_* empty; CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, WORKERS_AI_MODEL still set — unused by any code; Faizan to delete them and revoke the Workers AI token.
- NOT VERIFIED until 0018 + OpenAI key: real embeddings stored at 1536, backfill of the existing passages, meaning search via HNSW on Supabase, plus the Luna items listed above.

## 19 Dec 2026 (night) — real AI proof with GPT Luna + OpenAI embeddings: VERIFIED
- Env (names only): AI_API_KEY, AI_BASE_URL, AI_MODEL, EMBEDDINGS_API_KEY, EMBEDDINGS_BASE_URL, EMBEDDINGS_MODEL all set (base URLs https://api.openai.com/v1, models gpt-6-luna / text-embedding-3-small); CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, WORKERS_AI_MODEL absent. 0018 live (a 3-number probe vector refused: "expected 1536 dimensions").
- `scripts/live-embeddings.mjs` (new): 9/9 — backfill 4/4, all vectors 1536, a question sharing no keywords finds the heart-failure passage first (all topics via HNSW ~0.55 s, topic-scoped ~0.85 s), pure vector ranking correct, wrong-size vector ignored, TEST note restored. First run failed 2 checks because the test question shared the word "one" with "TEST … Topic One" passages (keyword + vector fusion ranked those first) — test question fixed, no app change needed.
- `scripts/live-step8.mjs --real` now uses the real embeddings too: 30/30 (prompt v3 and v4). Fixed on the way: the repeat-question cache missed because differently-cased questions embedded slightly differently → `lib/ai/tutor.ts` embeds `normalizeQuestion(question)`. With embeddings on, something is always retrieved, so off-topic refusals now come from the model (checked in English / Roman Urdu / Urdu script) — the step8 checks say so. One run had a single 400 on explain-after-wrong that did not recur; the script now prints provider error bodies.
- `scripts/ai-test-pack.mjs` on gpt-6-luna: run 1 (prompt v3, kept as `ai-test-results/gpt-6-luna-run1-v3.md`) language 20/22 + a "SOURCES: 1" leak. Fixes in `lib/ai/prompt.ts`: per-request reply-language line (`LANG_LINE`), `parseAnswer` strips a SOURCES marker at the end of the last line; PROMPT_VERSION → `v4-to-confirm`; logic tests 16/16. Run 2 (`ai-test-results/gpt-6-luna.md`): length 6/6, refuse 4/4, traps 3/3 (human read), language 22/22, all inside the material; median 1.65 s; 656 input + 56 output tokens per answer ≈ $0.0001; whole run ≈ $0.002. Borderline: Q6 orthopnoea wording. Details + judgement: FINAL-REPORT §4.
- Browser (localhost:3000, TEST Monthly account): /tutor answers in Roman Urdu and Urdu script with source links, English treatment question refused, counter 10→7 today / 200→197 month; Highlight Ask AI from the PDF viewer → answered from the highlighted line only, source = the revision note, counter → 196. For this the TEST lecture note temporarily held AI-TEST-PACK passage A and the TEST revision note its real PDF text (the seed stores a short label, not the PDF text layer), both restored and re-indexed afterwards (4 passages, all embedded). Tutor copy now says "Ask in English, Roman Urdu or Urdu".
- Checks after the changes: tsc, eslint, build clean; test:logic 16/16; db-proof 103/103; live-step8 (stand-in) 35/35; live-step8 --real 30/30.
- STILL NOT VERIFIED / OPEN: answer-length rule + prompt v4 still "to confirm" (team read + real student questions); production cost per answer with real-size passages is an estimate (~$0.0003), not measured; Vercel env (six AI_* / EMBEDDINGS_* names, no CLOUDFLARE_*) and revoking the old Workers AI token are Faizan's; TEST seed cleanup pending (`node scripts/live-seed.mjs down`, delete the six `cme.seed.*` accounts, then `select setval('mcq_public_seq', 1001, false)`).

## 21 Dec 2026 — promo codes, student plan filter + CSV, payment/contact details, one AI Tutor panel, no AI numbers
- `supabase/migrations/0019_promo_codes_student_list.sql` (Faizan runs it; NOT assumed run): `promo_codes` (0–100%, Monthly/Yearly/both, max uses, last day, disable) with `used_count <= max_uses` as a table check; `promo_redemptions` (student, code, discount, plan, list price, amount, payment/subscription, pending/applied/released, date), one live redemption per student per code; `promo_quote`, `promo_redeem_free` (100% → plan at once, row lock on the code), `promo_submit_payment` (reduced-amount payment + redemption in one transaction); payment rejected → use given back, verified → applied (triggers); `admin_students(plan, q, limit, offset)` with email + plan start/end. All service-role only; students read their own redemptions.
- Buy page: promo code box (server quote, 30 tries/hour), reduced price, 100% = "Activate" with no screenshot; clear errors for wrong / expired / disabled / used-up / already-used / other-plan codes. Plans: payment history (payments + promo, incl. 100% codes). Admin → Students → Promo codes tab (create, disable/enable, redemptions); payment check + student page show the code.
- Admin → Students: Free / Monthly / Yearly filter, columns name, email, WhatsApp, college, university, year, plan start/end; CSV download of the filtered list (`/admin/students/export`, formula-safe cells, audited).
- Settings: saved with upsert, CRLF → LF; buy page shows the contact number too; Talk to a real person number is a tap-to-call link.
- One AI Tutor: `/tutor` page removed; `components/TutorPanel.tsx` is a small panel (chat, past conversations, usage in words) opened by the doctor icon, the sidebar entry, Highlight Ask AI (also from the Tutor-mode notes frame via postMessage) and Explain my mistake. Free: locked → Plans. Hidden in Practice and Mock; in Tutor mode it opens only from Explain / Highlight (no floating button, so it cannot be used as unrecorded help before answering).
- No AI limit numbers student-facing: Plans "AI Tutor for daily study" / "AI Tutor with higher limits, best for exam season"; sidebar chip the same; the browser now gets usage as words only (plenty / low / done). Soft limit message: "That's it for today — it resets tomorrow. Yearly gives you more." (daily stays soft: they may still ask from the month); monthly cap message gives the reset date. Limits unchanged in `PLAN_CONFIG`.
- 0019 confirmed run by Faizan (22 Dec 2026). Checks: tsc, eslint, build clean; test:logic 16/16; db-proof 129/129 (+27 for 0019); live-promo 57/57 (incl. two students redeeming a single-use code at the same moment → exactly one wins); live-step9 28/28, step8 35/35, step3-http 24/24, step4b 12/12; step4a 31/34, step56 32/33, step7 15/17 — the failing checks expect HTTP 404 but get 200 with the not-found page (no content leaked): caused by the streaming `loading.tsx` skeletons from 6d69713, reproduced on 1ab4100 for 4a and 56 before this change.

## 22 Dec 2026 — real HTTP 404s again with the loading skeletons
- Cause (Next 16 docs, loading.md "Status codes"): once a `loading.tsx` fallback streams, the status is fixed at 200, so `notFound()` in a page under the group-level skeletons (6d69713) answered 200 + not-found page.
- Fix: group-level `loading.tsx` removed from `(student)`, `(exam)`, `admin/(panel)`; skeletons now sit per section (one-line `loading.tsx` re-exporting `PageSkeleton` / `ExamSkeleton`), BELOW small guard layouts: admin `check/`, `students/`, `settings/` (role), `session/[id]` + `mock/[id]` (ownership), `topic/[id]` + `browse/[blockId]` (exists; cached catalog, no extra query). Dashboards moved into `(home)` route groups, browse index into `browse/(index)` (URLs unchanged). The PDF reader has no server skeleton (its chapter check needs `?topic=`, which layouts cannot see); the viewer keeps its own page skeleton.
- Checks: tsc, eslint, build clean; logic 16/16; db-proof 129/129; live 3-http 24/24, 4a 34/34, 4b 12/12, 56 33/33, 7 17/17, 8 35/35, 9 28/28, promo 57/57; unknown topic / block / session / mock / note → 404, real pages 200 with the skeleton streamed.

## 22 Dec 2026 — design upgrade, admin-only experience, live-site fixes
- Admin accounts land in `/admin` and see only the panel; student pages send them back there. Role check + MFA on every `/admin` route unchanged. Students see no admin entry and are refused at `/admin`.
- Every student and admin screen reworked in `app/globals.css` and the pages (Unslop audit first, Hallmark lint as second check; no Astryx, no Hairline, no new library). Before/after pictures, desktop + mobile: `docs/design-2026-12-22/`.
- Copy: one message once per screen; free preview size is never a number student-facing. "Minors" is explained as "The smaller subjects of this module, outside the main five" — TO CONFIRM with the team.
- TEST content: hidden from students by `lib/student/test-content.ts` (title starts with TEST); still visible to the TEST accounts. Seed data not deleted. All content today is TEST, so a real student sees empty states until real content is published.
- Counts come from one place (`lib/student/catalog.ts`). Search finds modules and subjects. Times are Pakistan time. Profile is editable. Notes reader uses the full width. Branded 404 and error page. Bookmark and confidence show a saved / not saved message.
- Forgot password: `/forgot-password` → email → `/auth/confirm` → `/reset-password`. Supabase accepted the emails; arrival in a real inbox NOT verified. The live `/auth/confirm` address must be in Supabase Redirect URLs (`docs/DEPLOY.md`).
- Bugs found on the way: a dropped database connection signed students out as "suspended"; practice and mock answers reported "saved" even when the write failed. Both fixed.
- Checks on the final build: tsc, eslint, build clean; logic 16/16; db-proof 129/129; live-design 33/33 + 22/22; 3-http 24/24; 4a 34/34; 4b 12/12; 56 33/33; 7 17/17; 8 35/35 (stand-in AI provider); 9 28/28; promo 57/57. The failed-write path itself was not simulated.
- Left as is: Hallmark's colour-literal findings (187, not visible to users); Inter and the cream paper are V4 and locked.

## 22 Dec 2026 — Premium design run (every student screen, admin panel inherits it)
- Direction and rules: `docs/DESIGN.md`, section "Design system update". No backend, plan, limit or migration change.
- New: `components/Plate.tsx` (11 line drawings), `AiMark`, `ExampleQuestion`, `Examples`, `ModuleCards`, `CopyButton`,
  `/ai-tutor` (Free example page). Removed: `DoctorRobot`.
- No student screen says "being prepared" or "coming soon"; `live-design.mjs` checks this on every page.
- Admin Settings has two new optional fields: `contact_hours`, `contact_reply` (shown on Talk to a real person when filled).
- Tutor mode shows "Checking your answer" while the server replies.
- Pictures: before = `docs/design-2026-12-22/after`, after = `docs/design-premium/after` (`node scripts/shots.mjs after`).
  `*-with-sample-details-*` show TEST payment details, not real ones.
- Checks: tsc, eslint, build clean; logic 16/16; db-proof 129/129; live-design access 35/35, student 22/22;
  3-http 24/24; 4a 34/34; 4b 12/12; 56 33/33; 7 17/17; 8 35/35; 9 28/28; promo 58/58.
- Open: contact number, bank and Easypaisa details are empty; no real content is published; no terms or privacy page exists;
  the example MCQ's four option explanations need the content team's review; password reset email still unproven end to end.

## 23 Dec 2026 — Rebuild from the wireframes, Phase 1 and Phase 2 screens
- Contract and page-by-page result: `docs/wireframe-map.md`. Pictures: `docs/wireframe-rebuild/after` (before = `docs/design-premium/after`).
- Decision (Faizan, 22 Dec 2026): Phase 2 screens are built now; real function only where a spec exists. This replaces "do not build Phase 2" in the older notes.
- Real: flashcards (admin writing, AI drafts, second-person check, FSRS review), own notes and highlights, study planner, analytics. Placement only: OSPE / Viva, past papers, emergency revision, rank.
- Migration 0020 (run by Faizan 23 Dec): adds `flashcards`, `flashcard_reviews`, `own_notes`, `study_plans`, `study_plan_items`, three server-only functions and three triggers. RLS on all five; no policy on `flashcards` (server only); students read only their own rows and write nothing directly. No existing data changed.
- TO DECIDE: "New flashcards a day" in Admin, Settings. Until it is filled no card can be published.
- Only new library: `motion`. Phone, throttled: about 42 KB more JavaScript on student pages (23 KB of it Motion); reader 0.54 s before, 0.5 to 0.7 s after; curriculum's largest picture is later (0.6 s before, about 1.4 to 1.9 s after); no layout shift, 57 to 61 frames a second.
- Checks: tsc, eslint, build clean; logic 21; db-proof 157; design 40 + 22; 3-http 24; 4a 34; 4b 12; 56 33; 7 17; 8 35 (stand-in AI); 9 28; promo 59; phase 2 cards 37, plan and notes 30. No failures. AI card drafting ran once with the real model on TEST questions; quality on real notes is not judged.
- Tests: `node scripts/live-phase2.mjs cards` and `... plan`. Speed: `node scripts/speed.mjs`.

## 23 Dec 2026 — Design correction run: the wireframes' blue, teal and white
- Rules: `docs/DESIGN.md`, last section. Differences from the drawings: end of `docs/wireframe-map.md`. No backend, plan, limit or migration change.
- Pictures: `docs/wireframe-correction/before` and `/after`. `components/Pic.tsx` holds the one-to-one map; `public/pics` the files.
- The 14 original block, module and subject pictures were missing during this run; they are back and used (next entry).
- No doctor avatar and no landing picture was supplied: the doctor is a line icon (`components/AiMark.tsx`), the landing picture is cut from the wireframe PDF, page 2.
- One AI chatbot, opened by the floating doctor only. Tutor Mode has its own start page.
- Blank dashboard (25 s): not reproduced in 8 visible loads and one 27 s background-tab load (`node scripts/live-hidden-tab.mjs`). The skeleton is now clearly visible and pages no longer fade in from nothing.
- Copy: 195 places where words and values were separate text pieces are now one string.
- Phone, throttled: largest item on curriculum 1.29 to 1.49 s, dashboard 1.6 to 2.7 s; no layout shift except 0.021 in the reader.
- Checks: tsc, eslint, build clean; logic 21; db-proof 157; design 40 + 22; 3-http 24; 4a 34; 4b 12; 56 33; 7 17; 8 35 (stand-in AI); 9 28; promo 59; phase 2 cards 37, plan and notes 30.

## 23 Dec 2026 — Every picture rebuilt at its real size
- Cause of the blur: the supplied feature crops are 290 to 690 px wide and had been enlarged 2x, then stretched again by their slots.
- The 14 block, module and subject pictures now come from the originals in `docs/pics in website` (up to 1600 x 900).
- The 15 feature pictures come from `docs/wireframes/design_wireframes.pdf` at its own pixels: the PDF pages hold more of each drawing than the supplied crops. Nothing is enlarged.
- Rule: a slot is never larger than its file. `scripts/shots.mjs` reports ENLARGED on every screen; `SIZES=1` lists shown size, file size and sharpness.
- MISSING: a landing hero picture. The only drawing of it is 210 px wide, so the picture was removed. Needed: 1280 x 880 or larger.
- MISSING: large files of the 15 feature pictures. At the drawings' size they are sharp on a normal screen, softer on phones and other high-density screens.

## 23 Dec 2026 — Ten fixes: two kinds of notes, team-managed topics, working previews, admin closed to outsiders
- Pictures: `docs/wireframe-correction/fixes-before` and `/fixes-after` (after = the live site).
- Migration 0021 (run by Faizan 23 Dec): note kinds are `master` and `revision`; every note has a topic; hidden topics leave lists, search and AI; admin rights inside the database need MFA; students read only the settings their screens show.
- What happened to the old records (all TEST): 3 lecture notes became Master Notes, 1 revision note stayed, 1 textbook chapter became 2 Master Notes (Topic One pages 2 to 3, Topic Two pages 5 to 6). The chapter row, its page ranges and its file are kept, hidden. `node scripts/convert-textbooks.mjs` (dry run without `--go`) does the same for any later chapter.
- Study planner: Yearly only. Free and Monthly use the form; the message comes at Create and nothing is saved. Quiz Builder: the same for Free. With nothing published a subject can still be ticked, so the preview works on an empty bank.
- Found and fixed on the way: the mock-exam scope action had no role check; an exam could be marked by someone who knew both its IDs; the database accepted an admin password without MFA.
- To everyone but the team, `/admin` and everything under it is the ordinary missing page (`proxy.ts`), and each page, action and route still checks role and MFA itself. A technical header on that answer shows only that the address is treated as missing.
- Checks, live site: outsider 36; design 39 + 22; 3-http 24; 4a 34; 4b 31; 56 35; 7 15; 9 28; promo 59; phase 2 cards 37, plan 19, gates 24. On this computer: logic 21; db-proof 177; 8 36 (stand-in AI). Run `live-outsider` without the payment, promo or 4a suites beside it: they change settings too.
- Emergency revision, OSPE, past papers: still placement only, no specification.
- Found and closed: three seed team accounts (one superadmin, no MFA set up) and the test team accounts the activity log keeps still opened with the known test password. All are locked (random password, sign-in ban, suspended); `scripts/live-lib.mjs` and `live-seed.mjs` now lock them by themselves and `live-outsider` checks it (37 checks).
- The one real superadmin account has its authenticator app set up (checked on the server, 23 Dec 2026).

## 24 Dec 2026: Fifteen-item run: fixes, premium look, placeholder data out
- Migration 0022 (run by Faizan 23 Dec): role rights in the database, remembered devices, `answer_days` counted by a trigger.
- Pictures: `docs/redesign-2026-12-23/before` and `/after` (after = the live site). Rules of the look: last section of `docs/DESIGN.md`. Payment, contact, settings and student screens are not saved as pictures: they show real details.
- Removed: five demo accounts with their two answers and two bookmarks; every old locked `cme.live.*` account; six TEST note edits; the TEST textbook chapter with its two page ranges; 25 unused TEST files in R2; the example conversation in the locked AI panel; the backup line.
- Kept, needed by the test suites and hidden from real students: 4 TEST topics, 18 TEST MCQs, 6 TEST notes, 1 TEST mock, the accounts `cme.seed.free`, `cme.seed.monthly`, `cme.seed.yearly`, `cme.test.free`, and the locked `cme.seed.author`, `cme.seed.reviewer`, `cme.seed.admin` (they own the TEST content). The four TEST students are listed under Admin, Students.
- "New flashcards a day" is empty again (a test had left a 2): the team must set it before a card can be published.
- The payment and contact suites never change the real settings any more.
- Checks on the built site: roles 28; outsider 36; design 22 + 39; 4a 35; 4b 31; 56 35; 7 12 (three textbook checks went with the textbook); 8 36 (stand-in AI); 9 27; promo 56; phase 2 cards 37, plan 19, gates 24; logic 24; db-proof 200.
- Checks, live site, 24 Dec: roles 28; outsider 37; design 56; 4a 35; 4b 31; 56 35; 7 12; 9 27; promo 56; phase 2 cards 37, plan 19, gates 24. Real AI model (`live-step8.mjs --real`, `gpt-6-luna`) with Master and Revision Notes: 31. In a real browser: the payment button turns within 10 ms, a double press sends one proof, a wrong file gets a clear error.

## 24 Dec 2026, later: design flaw run (16 items)
- Rules it follows: last section of `docs/DESIGN.md` ("one place, said once"). No migration, no content change. The planner gate is untouched: Yearly only, at Create, nothing saved before it.
- Cause of the slow feel: every screen had a blank skeleton file, the page faded in from nothing, and the menu only changed after the server answered. The skeleton files are gone, the menu marks the pressed page at once, links load on hover, and visited pages are reused for 30 seconds.
- One tab look (`components/Tabs.tsx`), one waiting state (`components/Waiting.tsx`), numbers that count up (`components/Num.tsx`). Reduced motion is respected.
- `scripts/live-design.mjs` now also checks: one heading per page, no heading twice, a breadcrumb with words, no sibling tabs inside a child page, "Help & Support" everywhere. `scripts/nav-speed.mjs` measures menu presses in a real browser.
- Speed on the live site before this run: desktop, middle value: menu 34 ms, empty screen 566 ms, page ready 596 ms (slowest 1378); phone 35, 677, 706 (slowest 873).
- Checks on the built site: design 61; outsider 36; roles 28; 4a 35; 4b 31; 56 35; 7 12; 8 36 (stand-in AI); 9 27; promo 56; phase 2 cards 37, plan 19, gates 24; db-proof 200.
- Live, 24 Dec (commit cb9b0f1). Speed on the live site after this run, three desktop and two phone runs: desktop, middle value: menu 11 to 13 ms, empty screen 0, page ready 323 to 511 ms (511 straight after the deploy); phone 16 to 17, 0, 57 to 70. A first visit takes about 0.3 to 0.7 s, of which about 0.23 s is the network; a page seen in the last 30 seconds opens in about 45 ms.
- Checks, live site: design 61; outsider 37; roles 28; 3-http 24; 4a 35; 4b 31; 56 35; 7 12; 9 27; promo 56; phase 2 cards 37, plan 19, gates 24 (426, none failed). Motion runs and stops with reduced motion; the first choice stands above the fold on 1366x650 and 390x844.
- Pictures: `docs/flaws-2026-12-24/before` and `/after` (after = the live site). Contact, payment, admin students and admin settings are not saved as pictures.
- Not checked: a physical phone, Safari, Firefox, and the real AI model in this run (its code did not change).

## 24 Dec 2026, evening: content system run
- Migration 0023 (Faizan runs it BEFORE this version goes live): `mcqs.key_point`, `mcqs.explanation_image_r2_key`, a flashcard needs only its topic, the setting "New flashcards a day" is deleted. The explanation of every option was already stored (`mcq_options.explanation`); the rule that every option needs one before publishing stays.
- One answer reveal everywhere (`components/McqOptions.tsx`): Tutor Mode, Practice and Mock reviews, the admin preview and the check screen.
- Word import (`lib/admin/docx.ts` reads the file, `lib/admin/word.ts` the format, `content/mcqs/import/word.ts` saves): preview, errors per question, drafts only, all or nothing. Template: `lib/admin/mcq-template.docx`, made by `scripts/make-mcq-template.py` with an example that is not medical.
- Found and closed: the host refuses a request over 4.5 MB (measured: 4.0 MB accepted, 5.2 MB refused), so larger PDFs and Word files could not be uploaded. They now go up in parts (`lib/admin/parts.ts`); leftovers are deleted after a day.
- Flashcards: 15 (Monthly) and 30 (Yearly) new cards a day in `lib/plans.ts`, due reviews without limit, AI drafting removed. The column `ai_drafted` stays unused.
- `fflate` is now named in package.json: it reads the Word file (a zip) and was already installed through read-excel-file.
- New suite: `scripts/live-content.mjs preview | import | form | big | mock`. Run "big" alone: it fills a slow line. Suites 56 and 7 share the seed students, so one after the other.
- Migration 0023 run by Faizan 24 Dec. Live (commit 2b936c4), none failed: content import 35, form 13, big 5, mock 6; phase 2 cards 41; design (student) 22; 4a 35; 4b 31; 56 35; 7 12; 9 27; roles 28; outsider 37. Local: logic 33, db-proof 208.
- Found by the live proof and fixed: the page jumped when a diagram arrived, because no room was kept for it.
- Pictures: `docs/content-2026-12-24` (live site, TEST content). All TEST content of this run is deleted. The test questions used up public IDs to about CME-1105, and an ID is never used twice, so the first real question gets a higher number.
- Windows with animation effects off (Faizan's computer) asks for reduced motion, so the reveal opens without movement there.
- Not checked: a physical phone, Safari, Firefox, a Word document with real content of the team.

## 24 Dec 2026, night: fast menu, and a superadmin publishes own work
- Cause of the slow menu: every opened page sent up to 32 requests for the pages behind its links, which is no use for pages made fresh for each person; visited pages were forgotten after 30 seconds; and the loading sign came up at once. Now links fetch nothing by themselves (`components/Link.tsx`), the menu's own pages are made ready quietly after a page has settled, they are reused for 2 minutes, and the loading sign waits 0.2 s. An answered question refreshes the numbers (`scripts/live-fresh.mjs`).
- Live site, `scripts/nav-click.mjs`, before → after (commit 0189be7), middle value and slowest: student 849 (1690) → 118 to 130 ms (223); admin 1161 (3217) → 151 ms (678); phone 525 (626) → 102 ms (111). Back after more than 2 minutes: 2239 → 1452 ms, both measured beside other work.
- Migration 0024 (Faizan runs it): a superadmin may check and publish own MCQs, notes, mock exams, flashcards and changes. Authors and reviewers still cannot, in the server and in the database. A batch still needs 10% opened, at least 3, from everybody.
- New suite: `scripts/live-own-work.mjs`. `db-proof` now has 237 checks.
- The notes page said "Checked by a second person"; that is no longer always so, it now says "Checked by our team".
- Migration 0024 run by Faizan 24 Dec. Live (commit 7b4fa6d), none failed: own-work 27, 4a 35, 4b 31, roles 28, outsider 37, content form 13 and import 35, phase 2 cards 41. All TEST content removed.

## 24 Dec 2026, later that night: published content did not reach students
- Reported by the founder's test: topic "TEST Cell Membrane" with 10 MCQs, 2 notes and 3 flashcards, all published, but every student screen was empty.
- Cause: `lib/student/test-content.ts` (from the placeholder clean-up) hid every topic, note and mock whose title starts with "TEST" from everybody but the accounts of the live scripts, and the admin panel did not say so. The database and the publishing rules were right.
- Fix: a title never decides. Rows of the automated checks are known by their ID (the 4 seed topics, the seed mock, and topics made by a live script, which get an ID starting with 7e570000). Everything else that is published is shown.
- The live scripts now touch only rows they made or the seed, by ID or author; several used to pick or delete by the word TEST.
- New: `scripts/live-visible.mjs ["topic title"]`, an ordinary 1st Year Monthly student (and a Free one) through every screen. On the old version 15 of its 16 checks failed.
- Live (commit fc4697d), none failed: visible 19 (topic, 10 MCQs, both notes, 3 flashcards, search, Tutor reveal on all 10), one real AI question answered from both notes of the topic; 56 35; 7 12; 4b 31; design (student) 22; phase 2 cards 41; content mock 6; outsider 37. Built site locally: 4a 35, roles 28, own-work 27, content form 13, AI suite 36. Pictures: `docs/visible-2026-12-24`.
- Open: the Free preview still holds the seed items (10 MCQs, 2 notes), which real students do not see. The team picks real ones in Content, Free preview.

## 24 Dec 2026, evening: eight claimed flaws checked on the live site, the real ones fixed
- **Quiz Builder:** highlighted 20 with only 10 MCQs, empty subjects could be ticked. Now the largest possible number is chosen, larger ones are off, "All 14" appears when no fixed size fits; empty parts are one grey row, "No MCQs yet". The server keeps the last word (`TopicPicker`, `Choices`, `QuizForm`).
- **Analytics, Curriculum:** finished counts leave out empty blocks, modules and subjects; empty blocks say "No topics yet".
- **Accuracy** is "Not yet" before the first answer (Dashboard twice, Analytics). **Topic page:** the state stands under the title. **Footer:** Plans only. **Doctor button** clears the footer from 901 px up. **Top bar:** a Search button (Enter still works). Flashcards: "Checked by our team".
- **Not a flaw:** Free Flashcards "No modules yet" is nowhere on the site.
- **Tests:** `live-step56`, `live-step7` and `live-visible` read the Free preview from the database: the team moved it to their own topic and the old fixed topic made them fail. `live-design` checks the new Quiz Builder rule and "Not yet". No migration.

## 24 Dec 2026, night: fixed structure, flashcards that flip
- **Structure is fixed:** years, blocks, modules and subjects have no form and no server action any more (`saveTopic`, `moveTopic`, `deleteTopic` write to `topics` only). Moving and hiding them went too. No migration; the rows are untouched.
- **Flashcards turn over in 3D** (`Study.tsx`, `.flip` in `student.css`): click, tap or Space, as often as wanted; the grading buttons come after the first turn; hover lifts the card; with reduced motion the answer is there at once. The next card is a new element, so its answer never shows while turning. Limits and scheduling were not touched.
- **Proof:** `live-structure.mjs` (controls, forged requests by superadmin and author, topic add to delete) and `live-flip.mjs` (mouse, Space, reduced motion, phone touch, four grades against the date on the button).
- **Live (commit 38efa45), none failed:** structure 18, flip 27, phase 2 cards 41 (Monthly 15 and Yearly 30 new cards, reviews without a limit), visible 19, 4a 35, 4b 31, outsider 37.

## 24 Dec 2026, late: attempts, Review all, AI Tutor panel, notes that remember the place
- **Attempts** (`Runner.tsx`, `useLeaveGuard.ts`): no Skip button; going on without an answer counts as skipped, in the navigator and in the reminder before submitting. The site menu is hidden. Leaving by a link, search, log out or the Back button asks first, and the words say what really happens to the answers (saved, session ends, lost, or the mock's clock goes on). Closing or reloading the tab can only show the browser's own question. The navigator is 184 px wide; Tutor notes stand at the right.
- **Review all** (`flashcards/review`): every card of a topic, Previous and Next, no grading. `reviewCard` only reads, so no date, interval or limit can change. A card fetched ahead is asked for once, and "busy" is its own state: with `useTransition` a quick press of Next was lost while the following card was loading.
- **Study header** counts at once: `rateCard` returns the new figures.
- **AI Tutor panel** opens in full with the past chats; one panel icon in the header hides and shows them.
- **Notes** open where the student stopped, on any device: table `note_positions` (migration 0025, Faizan runs it), `POST /api/reading`, a share of the page and not pixels. Without the table the notes work as before. Text at the right edge came from the PDF itself; the viewer adds a white margin only when the file has none.
- **Search** lists a note once, with the text that was found.
- **Proof:** `live-attempt.mjs desk|phone|mock`, `live-review-all.mjs`, `live-reading.mjs panel|notes`; `db-proof` checks 0025.
- **Notes, added after the live check:** places are sent in order; an unchanged one is not sent again; a place read further on another device wins over what an open tab remembers; opening a short note on a big screen does not change the saved place.
- **Migration 0025 run by Faizan 24 Dec.** Live as Free and Monthly at 1440 and 390, none failed: attempt desk 67, phone 53, mock 15; review-all 29; flip 27; panel 46; notes 40; phase 2 cards 41; visible 19; 56 37; 7 12; design (student) 22; outsider 37. `db-proof` 243.
- **Sign-out fixed (Faizan said yes):** Log out, a refused login and a replaced device now end only their own session (`scope: "local"`). Before, each of them signed the account out everywhere. A new password and a suspended account still end every session. Checks in `live-step3-http.mjs`.

## 24 Dec 2026, last: Tutor Mode notes panel, readable
- **Was:** the whole A4 page squeezed into the panel: body text 8.7 px on a computer, 5.8 px on a phone, and the lower end of the panel below the screen.
- **Now** (`PdfViewer.tsx`, `compact`): opens with the body text at 15 px (14 on a phone) or more, whatever size the file uses; zoom out to the whole page, in to 500%, 100% = readable size, Fit the width; scrolls and moves sideways inside the panel only (mouse can pull a picture); full screen with the tabs (an iPhone has none for pages: the notes cover the window). Each zoom draws the page again, so diagrams stay sharp. It is the real PDF page, no reflow; only empty paper around everything drawn is left out.
- The panel is 44% wide (was 40%) and always ends inside the screen. Saved highlights are marked as in the Notes reader; the reading place is shared with it.
- **For the team:** an A4 page with 10.5 pt text has lines wider than the panel at 15 px. PDFs with 14 pt body text (or A5 pages) fit without moving sideways on a computer.
- Proof: `live-panel.mjs desk|phone`.

## 30 Dec 2026: big PDFs in the background, sharp notes, confirm boxes, "Explain my mistake"
- **Upload** (`components/send-file.ts`, `Sending.tsx`, `content/files.ts`): a big PDF is on its way from the moment it is chosen, in parts of 256 KB (more at once on a fast line). The note is saved at once and the sending goes on while the author works on other admin pages; the tab must stay open. Joining, reading, storing and the AI passages run after the answer (`after()`). A new PDF of a published note waits as a change with `file` in it and cannot be published before it was read; one without text comes back with the reason. The nightly clean-up says so when a file never arrived. Every preparation writes its times to `ops_log` (`note_file`). No migration.
- **Notes reader** (`PdfViewer.tsx`): was drawn once, at most 2 dots per pixel, then stretched. Now dot for dot at the real width and screen, again when the page gets wider or two fingers enlarge it; far pages give their memory back. pdf.js gets its colour profiles, fonts, decoders and letter tables from `/pdfjs/<version>/`, copied from the package before `dev` and `build` (`scripts/pdfjs-files.mjs`).
- **Freeze found on the way:** the invisible words were made inside the page, so the browser went through all styles for each word (10 s for three full pages). They are made outside now.
- **Confirm boxes:** no browser pop-up is left in admin or the reader; every one says what happens and names the item (`components/Ask.tsx`, `ConfirmButton ask={...}`).
- **Report a problem** has its name above the question; it was a bare warning sign.
- **Explain my mistake** answers from the team's explanations of the question also without notes; notes of the same topic only add to it. Prompt `v6-to-confirm` (only this request changed).
- Proof: `live-upload.mjs files|ask|explain`. `live-reading` takes the notes that are in the free preview now.

## 30 Dec 2026, later: Tutor Mode keeps its notes, and uses the whole width
- **Notes loaded again on every Next:** the address of the notes frame held the question. Now one frame per topic and kind stays open (`Runner.tsx`, the last five of a quiz over many topics), also when the notes are closed and opened again. Page, scroll, zoom and tab stay.
- **Links of the notes run out after 5 minutes**, and the storage hides that from the browser, so the panel and the Notes reader said "Page did not load". The viewer goes by the age of the link and takes a fresh one through the same plan check; the screen does not move.
- **Width** (1241 px and more): no side margins, notes 47%, the AI Tutor button in the top bar. From 1700 px question, notes and AI Tutor stand side by side.
- **Notes text cut at the right:** on a computer 100% is never wider than the panel. The margin crop goes by flat colour from each edge, because pages with a coloured header band were taken as full. A phone keeps 14 px and moves sideways.
- **For the team:** the "general" PDF (31.6 MB) has to arrive in full before its first page can be read.
- Proof: `live-tutor.mjs next|mixed|width`.

## 30 Dec 2026, night: notes open page by page and stay on the device
- **Why page 1 waited for the whole file:** every page of the team's PDFs pointed to one shared list of all pictures, so the viewer had to fetch all of them first.
- **Layout** (`byPage` in `lib/pdf.ts`, `storeNote` in `lib/admin/publish.ts`): after an upload each page lists only what it uses, and the file is written in page order. Pictures, fonts and words are copied byte for byte; the result is read again and must say the same on every page, else the original is stored. The end of the key says it: `-p<length>.pdf`. Files under 256 KB stay as they came.
- **Existing notes** (`layNotes`, nightly clean-up or "clean up" on Admin Home): the note, its version, cards and AI passages stay; the old file is deleted one night later.
- **Reader** (`components/note-file.ts`): the page on the screen first, then the rest as one stream in page order; a jump goes before everything. Only a page that is not here yet shows the ring. A lost connection is said in a line and the pages come by themselves.
- **On the device:** the parts are in the website's own cache (Cache Storage), encrypted; the key comes from the server only after the plan check. A new file version drops the old copy; the last 12 other notes are kept. An open note has its plan checked again every 10 minutes, and without a check no page opens after 30.
- **Real "general" note (31.6 MB, 45 pages), same line:** first opening, page 1: reader 96 to 97 s, now 4.8 s; panel 90 to 122 s, now 4.0 s. Second opening: reader 86 s, now 3.9 s; panel 132 s, now 1.7 s, nothing downloaded.
- Proof: `live-pages.mjs read|rules|store [panel]`. In `live-lib` the test browser no longer loads its own updates, and `serve` empties the cache.

## 30 Dec 2026, last: straight to Check & Publish, "Publish all", no content limits
- **No draft step:** an import (Word, CSV/Excel) puts its questions into Check & Publish as one batch. On new questions, notes and cards the main button sends; a draft is made only with "Save as draft".
- **Publish all** (`publishAll`): everything listed on the page (up to 1,000 of a kind), in one press, after opening 3 items or 10%, whichever is more. Own items stay, except for the superadmin. Every kind now logs that it was opened.
- **One waiting change per question or note** (`replaceChange`): sending again replaces it and keeps the picture or PDF it brought.
- **Limits removed** (migration `0026`): key point 500, card front 1000 and back 2000, difficulty 40, source 80, learning objectives 60 lines of 500, send-back note 500.
- **AI Tutor button:** in its corner while the notes are closed, in the top bar while they are open, and it glides between.
- Proof: `live-publish.mjs` (local only).

## 31 Dec 2026: Word formatting, Student Review, search to the topic, one saved place, student preview
Migration `0027` (run by Faizan) is needed before this code.
- **Word import keeps the look** (`lib/rich.ts`, `components/Rich.tsx`, `mcqs.formatted`): blue and bold headings, paragraphs, bullet and numbered lists, tables and diagrams, in question, options, explanation, why-wrong and key point. Stored as blocks, never HTML; shown only while its words still match the plain text, so an edit in the panel wins. Questions imported before stay as they are.
- **Student Review** replaces Operations: reads notes, MCQs and flashcards in the panel, reports correct / not correct. Author and superadmin see the reports. Students and payments are superadmin only.
- **Search** lists topics first, each with Open topic, its notes and its MCQs (locks on Free).
- **One saved place** per note for Notes, Tutor Mode and search, on both devices. Fixed: a tab left open could keep its own older place when the other device moved back to a spot that tab had saved (e.g. Back to start). Places are now compared by the time they were saved.
- **Student preview** (superadmin, Admin Home): Free, Monthly or Yearly, read-only. `proxy.ts` refuses every save, the database reads that account as a student (`preview_plan()`), a bar names the plan and leaves it.
- Proof: `live-five.mjs word|role|search|resume|preview` (local only).

## 31 Dec 2026, later: hidden topics close everywhere
The empty "general anatomy" seen in search was set to Shown again (activity log), so search was right. Testing a really hidden topic found leaks: its MCQs stayed readable (database rule), and showed in old quizzes, results, wrong-answer retry, saved highlights, own notes and at a note's direct address. Migration `0028` closes the MCQs; the screens now follow it. Proof: `live-five.mjs hidden`, `db:proof`.

## 1 Jan 2027: student preview works inside Tutor Mode, Practice and flashcards
- Before: in preview `/qbank/start` went back to the MCQ Bank (starting a session saves a row) and every button inside Tutor Mode or flashcards is a save, so `proxy.ts` refused it and the screen stayed empty.
- Now `/qbank/start` in preview opens `/preview/session`, the same Runner built from the link with no session row. Answers are checked with `GET /preview/data?op=key` (previewing superadmin only, 404 for everyone else, only questions that plan may read). Practice finishes on `/preview/result`, built from the link. Flashcards: Review all (`op=card`) and Study (`op=next`); rating and marking only move on or mark on the screen. Notes beside the question open with source `review:` (no saved place, no AI menu).
- Every save still fails at the server: `proxy.ts` answers 403 to every write while the preview cookie is set. Nothing new is needed in the database.
- Not in preview: mock exams, Quiz Builder start, AI Tutor / "Explain with AI" (hidden), bookmarks, highlights, own notes.
- Proof: `live-five.mjs inside` (19 checks, pictures `docs/five-2026-12-31/inside-*.webp`).

## 2 Jan 2027: search by the full name; reader controls stay on screen
- **Search** finds a topic, block, module or subject by its words (`search/page.tsx`): extra spaces, dashes and "the / of / and / a / an" no longer give "Nothing found". The closest name is first. Note titles and note text are still matched as an exact phrase by the database.
- **Notes reader:** previous, next, full screen and bookmark moved into the bar with the note tabs, and that bar stays on screen while scrolling (`Reader.tsx`, `student.css`). The reading line sits under it (`PdfViewer.tsx`).
- **Full screen kept going back to page 1** when opened from the middle (the browser scrolls before it announces full screen, and that was saved as reading). Fixed.
- Proof: `live-five.mjs find` (18 checks).

# CME Pakistan — Build Order

Follow in order. **One step at a time: build, run acceptance checks,
report, stop.** Do not start the next step until Faizan says continue.
Each step is small and verifiable. Rules: `CLAUDE.md`. Behaviour:
`SYSTEM.md`. Schema/security: `ARCHITECTURE.md`. Screens: `DESIGN.md`.

## Step 0 — Accounts checklist (Faizan/founder, code must not block on it)

- [x] Supabase project `cme-pakistan` created under CME org, Singapore
  region, Free plan, Healthy (18 Dec 2026; database password: Faizan).
- [x] Cloudflare/R2 work reported done by Faizan (18 Dec 2026 night;
  $0 expected inside free tier). Bucket + API token existence
  unconfirmed — verify at Step 4 per `CONNECTIONS.md`, no duplicates;
  confirm the ~$1 billing alert is set.
- [x] Vercel setup complete (18 Dec 2026).
- [ ] Domain attach — after development.
Code handles missing R2/AI env vars with clear errors until these are done.

## Step 1 — Foundation scaffold

Next.js App Router + TypeScript, navy theme tokens, folder structure kept
for the whole build, lint/format, `.env.example` (names only), README run
instructions, health-check page.
**Accept:** `npm run dev` serves the app; build passes; no secrets in repo;
theme tokens used on a placeholder dashboard shell (desktop + mobile nav).

## Step 2 — Database schema + RLS

Connect per `CONNECTIONS.md` (keys into `.env.local`, pgvector on,
"Confirm email" off until SMTP exists). SQL migrations for ARCHITECTURE.md tables (identity/plans, curriculum,
content, activity, AI, audit; Phase 2 tables deferred). RLS default deny
everywhere. Seed only structure: 1st year, Block A (Foundation, Blood),
Block B (MSK), Block C (CVS, Respiratory), six subjects per module incl.
Minors. **No invented medical content.**
**Accept:** migrations apply cleanly to a fresh Supabase project; RLS test
queries prove: anon reads nothing private; free student reads only preview
set; paid reads published paid content; student cannot select
`mcq_options.is_correct`/explanations pre-submission; author cannot publish
own content at DB/server level.

## Step 3 — Auth + plans + device limit

**Direct signup** asking exactly **Name, email, WhatsApp number,
college, university, year** (plus password; locked 18 Dec 2026 night),
login, onboarding, profiles/roles, subscription state server-side,
expiry → Free, device limit 1 laptop + 1 mobile/iPad with clear refusal
+ sign-out-old-device flow. Email-sending service is deferred until
after the build — signup/login must work without it (env-gated
placeholders only; password-reset/reminder email wiring waits with it).
**Accept:** signup stores all six fields on the profile; new user lands
on Free preview; second laptop refused, one
laptop + one mobile allowed; expired paid account drops to Free keeping
progress; plan cannot be changed from the browser (tamper test).

## Step 4 — Admin panel + content upload

Admin portal inside the same website at `/admin` (approved 18 Dec 2026
night): one login, server-side role check on every admin route/action
+ MFA, students never see/access it even by typing `/admin`; layout per
`admin-reference/` images. Hierarchy CRUD, learning objectives, MCQ editor
(per-option explanations, image), notes PDF upload to private R2 with direct
text-layer extraction + status (**text/document PDFs only, no OCR**;
lecture notes = separate PDF per topic; textbook chapter uploaded once
with page range set per topic), chapter-to-topic tick mapping, draft/publish with
author≠reviewer, plan tagging, free-preview picker (10 MCQs + 2 notes),
bulk MCQ spreadsheet import with duplicate/missing-topic checks, orphan
warnings, audit log, site settings (Talk number, payment details).
Build exactly the five-section simple panel in `ADMIN-PANEL.md`
(Home / Content / Check & Publish / Students / Settings), including
mock-exam creation, edit-as-new-version, Removed/restore, student
device reset + manual plan grant, team roles, connection-status lines.
Deleting a note from the admin panel must also remove its file from R2
(Faizan, 18 Dec 2026): soft-delete first — hide from students
immediately, keep the file recoverable for a few days — then purge the
R2 object and its extracted text/chunks so storage never fills with
orphans. Same rule for MCQ images.
**Accept:** student account opening `/admin` is refused server-side and
sees no admin data; team-flow test with dummy (clearly labelled test) content:
author creates draft → cannot publish → reviewer publishes → appears in
topic hub; text PDF upload extracts text directly (no OCR; image-only
PDF flagged for re-upload); chapter ticked to topic appears inside
topic showing only its set page range; import rejects duplicates/missing topics; audit log records
publish/settings changes; deleted note disappears for students at once
and its R2 file is purged after the grace period. Remove test content
after verification.

## Step 5 — Student core: dashboard, curriculum, topic hub, notes

Light dashboard (today/progress/continue/streak), Block→Module→Subject→
Topic browse (six subjects), topic hub, Notes tab (textbook/lecture/
revision), in-site PDF reader via presigned URLs after plan check (no download;
lecture = only that topic's PDF, textbook = only the topic's page
range, server-enforced),
free-lock states everywhere, search (titles-only for locked), bookmarks.
**Accept:** free user sees fixed preview + locks, cannot reach locked
content via URL/search/API; paid user reads notes in-site; presigned URL
expires; mobile layout verified at phone width; empty/coming-soon states.

## Step 6 — MCQ modes: QBank, Quiz Builder, Mock Exams

Tutor mode (corrected layout: LEFT question palette/attempts grid with
progress + timer | MIDDLE MCQ, explanation ONLY after an option is
selected | RIGHT "Open notes" button first, Lecture/Textbook notes
tabs panel only after clicking it; mobile same flow; see
`prototype-reference/tutor-mode-corrected-reference.webp`), visible
unique MCQ ID (`CME-1042`) on every question for reports/admin search,
Practice mode (answers at end), Quiz Builder (paid, cross-module select,
count/mode/pool, existing bank only), Mock Exams (server timer, autosave/
reconnect, palette, no help, server grading, instant results + review).
Flag/bookmark/confidence/assisted recorded; attempts lean rows.
**Accept:** Tutor layout matches the corrected reference (palette left,
MCQ centre, right side shows "Open notes" first and the notes tabs
panel only after clicking it — notes never on both sides, never open
by default); explanation hidden until an option is selected; palette
states and jump-to-question work; MCQ ID visible and admin-searchable;
answer keys absent from network payloads before submission
(inspect); grading correct server-side; mock refresh restores answers +
remaining time and device-clock change does not extend; Quiz Builder
mixes subjects across modules; free user locked out of builder/mocks/full
bank; wrong-only retry works.

## Step 7 — Progress: tracker, streak, basic analytics

Topic completion (notes + MCQs), syllabus tracker total/block/module/
subject/topic %, basic progress (scores, correct/wrong, today, weak topic
names), daily streak (PKT dates).
**Accept:** completing notes only does not complete topic; both done does;
percentages roll up correctly on seeded structure; streak respects PKT
midnight; free sees basic view only.

## Step 8 — Payments

Plans page (Free/Monthly Rs 500/Yearly Rs 1,500), bank + Easypaisa details
from site settings (empty state if unset), screenshot + transaction ID
upload, pending-verification state, admin payment queue verify/reject,
idempotent transaction ID, activation audit, expiry reminders wiring
(30/7/1 day; email-sending service deferred until after the build,
SMTP env-gated placeholder only).
**Accept:** duplicate transaction ID cannot activate twice; screenshot-only
without matching verification does not activate; activation sets correct
plan/period; rejection shows reason + retry; audit shows who/when.

## Step 9 — AI layer (provider-agnostic)

`lib/ai/provider.ts` with exactly three settings (key, base URL, model);
chunking + embeddings (pgvector) + keyword hybrid retrieval; entitlement
check before retrieval; exact-match cache with full key; usage counters
and limits (Monthly 10/day+200/mo, Yearly 30/day+600/mo, Free zero);
queue with Yearly priority; AI Tutor chat UI with sources + limit counter;
Highlight Ask AI; explain-after-wrong. Empty AI settings → clear
unavailable state, rest of site unaffected.
**Accept:** with a test provider configured by Faizan: answers cite CME
sources; out-of-material question refuses; free user cannot call AI via UI
or API; limit counters decrement and block at monthly cap; identical
repeat question served from cache yet still counts; hyper/hypo-style
near-duplicate does NOT hit cache; swapping the three settings changes
provider with no other code change. Final model chosen only after
`AI-TEST-PACK.md` passes.

## Step 10 — Polish, hardening, pilot readiness

Mobile/slow-internet pass, accessibility basics, rate limits, error/empty
states, Talk to a real person (settings-driven), settings/devices screen,
cheat test (answer keys, locked content,
shared account/device limit, payment fraud), load sanity designed for
1,000–1,200 users if they arrive (Faizan, 18 Dec 2026 — pilot is
smaller, but indexes, pagination and lean attempt rows must not need a
rebuild at that scale),
team-as-students test round fixes.
**Accept:** cheat-test checklist documented with pass/fail evidence;
pilot checklist ready. Deferred until after the build (decide before
pilot / public announcement, do not block Step 10 on them):
email-sending service, backup location + restore test, error service
(Sentry). Then pilot soft
launch (quiet). Phase 2 starts only after pilot, per SYSTEM.md section 6.

## Reporting after every step

What was built; files changed; how to run; env vars Faizan must fill;
acceptance checks run with actual results; open items encountered.
Never claim a check passed without running it.

## Optimization acceptance (applies across steps)

Per `OPTIMIZATION.md`, each step proves its slice: Step 4 — replaced
MCQ image deletes old R2 object, removed note purges after grace,
connection status on Admin Home; Step 5 — compressed uploads, lazy/
prepared note pages, cached dashboard on throttled mobile; Step 8 —
payment screenshot private in R2, one-click verify in Students,
screenshot purged after retention (short test value) while payment
record + verifying admin remain; Step 9 — exact-match cache, published-
only AI, short defaults, clear limit message; Step 10 — lean attempt
rows, log pruning, load sanity at
1,000–1,200 users.

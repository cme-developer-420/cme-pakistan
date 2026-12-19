# CME Pakistan — Claude Code Prompts

## ⭐ MASTER PROMPT — paste this ONE prompt only (Opus)

Faizan will paste this once. Claude then builds all of Phase 1 end to
end autonomously, step by step, without waiting for go-ahead between
steps. The ten step prompts at the bottom of this file are now an
**appendix / reference only** — they define each step's scope and
acceptance checks, but their "stop and wait for my go-ahead" lines are
overridden by this master prompt.

```text
You are building the real Phase 1 of CME Pakistan end to end, in this
folder, autonomously. I will not paste ten prompts and I will not
approve each step — you run the whole build yourself, in order, and
only stop for the few things listed under STOP CONDITIONS below.

READ FIRST, all of it, before writing code: CLAUDE.md, SYSTEM.md,
ARCHITECTURE.md, CONNECTIONS.md, DESIGN.md, ADMIN-PANEL.md,
OPTIMIZATION.md, PROTOTYPE-REFERENCE.md, BUILD-ORDER.md, START-HERE.md
and PROMPTS.md in this folder. Look at prototype-reference/ (approved
V4 design — keep that look, layout and tone; Tutor layout corrected per
prototype-reference/tutor-mode-corrected-reference.webp) and
admin-reference/ (five-section admin). Locked decisions in SYSTEM.md
override everything, including anything in the appendix prompts.
Phase 1 ONLY: no flashcards, study planner, OSPE, emergency mode, own
notes, past papers or gamification anywhere — not in screens, not in
plan copy, not in the database. Never invent medical teaching content;
use clearly labelled test content only for proof checks and remove it
afterwards. Never ask for, accept, print or commit secrets: I paste
real values only into .env.local on my laptop (names from
.env.example) and into Vercel env settings. .env.local is never
committed, never zipped, never shown in reports.

HOW YOU WORK — autonomous loop:
1. Do the ten steps in PROMPTS.md appendix order (1 scaffold/design
   shell, 2 Supabase schema/security, 3 auth/signup/plans/device,
   4 admin panel + R2 proof, 5 student site, 6 MCQ modes, 7 notes
   PDF viewer + progress, 8 AI layer, 9 payment, 10 test/hardening/
   deploy). Each appendix prompt defines that step's scope and proof
   checks — follow them, except ignore every "stop and wait for my
   go-ahead" line.
2. After EACH step, run an internal checkpoint before moving on:
   build passes, lint/typecheck pass, that step's proof/acceptance
   checks actually run (never claim a check passed without running
   it), and a quick self-review against SYSTEM.md locked decisions.
3. If a checkpoint fails, fix it yourself and re-run. Keep looping
   until it passes. Do not hand me a broken step and do not skip a
   proof check because it is hard.
4. Maintain PROGRESS.md in this folder as your running log: after each
   checkpoint append the step, what was built, files changed, proof
   checks with actual results, fixes you made, and anything deferred.
   Commit to git after each passed checkpoint with a clear message.
5. Keep going through all ten steps in this same session. If context
   or session limits force a pause, update PROGRESS.md first so the
   next session resumes exactly where you stopped by reading
   PROGRESS.md + this prompt — never restart finished steps.

STOP CONDITIONS — stop and ask me ONLY for these, nothing else:
- Secrets/keys I must paste into .env.local (Supabase URL/anon/
  service-role at Step 2, R2 keys at Step 4, AI key at Step 8 if
  needed, Vercel env at Step 10). When you hit one, tell me exactly
  which variable names to fill and where to get the values
  (CONNECTIONS.md), then wait. Do everything possible before and
  around that point first.
- Account actions only I can do (creating bucket/token, dashboard
  toggles like Supabase "Confirm email" off, Vercel deploy/domain).
  Give exact clicks, then wait.
- A genuine blocker you cannot fix after real attempts (same failure
  after 3 distinct fix attempts), or a decision that is truly mine
  and not answered anywhere in the pack docs. State the blocker,
  what you tried, and the options. For everything else, decide from
  the docs and proceed — do not ask permission for normal build
  choices.

NON-NEGOTIABLES (full detail in the docs — this is a reminder, not a
replacement):
- Design = V4 prototype. Desktop sidebar + mobile bottom navbar,
  navy theme. Floating doctor robot: locked on Free (tap opens
  Plans), hidden in Practice/Mock.
- Plans: Free fixed preview (same 10 MCQs + 2 notes, premium visible
  but locked, zero AI), Monthly Rs 500 (AI 10/day + 200/month),
  Yearly Rs 1,500 (AI 30/day + 600/month).
- Supabase: all Phase 1 tables per ARCHITECTURE.md, RLS default deny
  everywhere, service-role server-only, MCQ correct answers +
  explanations never sent to the browser before submission (server
  grading), author cannot publish own content. Proof at Step 2:
  migrations apply, anon reads nothing private, free reads only the
  preview set, paid reads published paid content, answer key not
  selectable by students.
- R2: private bucket, presigned URLs only after server plan check,
  no download button, textbook page range enforced server-side.
  Proof at Step 4: test PDF uploaded via admin exists in R2 AND as a
  Supabase row, free student refused before presigning, link expires,
  delete purges the R2 file, student hitting /admin is refused.
- Admin: same website at /admin, one login, server-side role check +
  MFA, five simple sections (Home / Content / Check & Publish /
  Students / Settings), connection status (Database/R2/AI) on Home.
- Signup asks exactly: Name, email, WhatsApp, college, university,
  year (+ password). Device limit 1 laptop + 1 mobile/iPad.
- Tutor mode: LEFT question palette (total/current/answered/wrong/
  bookmarked, progress, timer), MIDDLE MCQ, RIGHT "Open notes"
  button first — Lecture/Textbook tabs panel only after clicking,
  never open by default, never notes on both sides. Explanation only
  after an option is selected. Every MCQ shows its public ID
  (CME-1042). Practice/Mock: answers + explanations only at end;
  Mock has server timer, autosave, palette, no help, no robot.
- Notes are text/document PDFs (diagrams/tables inside fine), viewed
  in-site only, NO OCR — text extracted directly on upload for
  search / highlight Ask AI / AI tutor. Lecture notes = separate PDF
  per topic; textbook chapter uploaded once, ticked to topics, page
  range per topic.
- AI: provider swappable by three settings only (API key + provider
  address + model name), answers only from published CME material
  with sources, clear refusal when not in material, exact-match
  cache only, every question counts toward limits, Free zero AI.
  If no AI key is available yet, build the full layer behind the
  three settings with a clearly-labelled stub and prove limits/
  cache/refusal logic with tests — do not block the build on the
  model choice.
- Payment: bank + Easypaisa, screenshot + transaction ID, admin
  verifies before activation, duplicate transaction ID cannot
  activate twice, screenshot private in R2 and purged after
  retention (default 30 days), payment record kept permanently.
  Bank details + Talk number are placeholders in admin Settings,
  never hardcoded.
- Scale/optimization per OPTIMIZATION.md: design holds 1,000–1,200
  users, attempts store IDs/answers only, storage hygiene
  (hide-then-purge), mobile speed, lean database.
- Deferred until after the build (placeholders only, never block):
  email-sending service, backup location, Sentry/error service,
  final logo, AI model choice.

FINISH: when Step 10 checkpoints pass, write FINAL-REPORT.md (what
was built per step, proof/security check results with evidence,
how to run, env vars I must fill by name only, what is deferred,
known limitations), update PROGRESS.md to complete, and create a zip
of the project WITHOUT node_modules, .next, .env.local or build
caches. Then give me one final summary message pointing to
FINAL-REPORT.md and the zip. That final report is the only report I
need — no per-step reports to me during the build, PROGRESS.md is
your log.

Start now: read the docs, create PROGRESS.md, begin Step 1.
```

---

## Appendix — the ten step prompts (reference only)

These define each step's scope and acceptance checks for the master
prompt above. **Do not paste them one by one** unless Faizan
explicitly wants a manual step-by-step run. Their "stop and wait"
lines do not apply under the master prompt.

## Step 1 — Scaffold + design shell

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, CONNECTIONS.md, DESIGN.md,
ADMIN-PANEL.md, OPTIMIZATION.md, PROTOTYPE-REFERENCE.md, BUILD-ORDER.md
and PROMPTS.md in this folder, and look at prototype-reference/ and
admin-reference/. We are building the real Phase 1 of CME Pakistan end
to end. Approved design is the V4 prototype: keep that look, layout and
tone. Do BUILD-ORDER Step 1 only: Next.js App Router + TypeScript
scaffold, navy theme tokens matching the prototype, desktop sidebar +
mobile bottom navbar shell, placeholder dashboard in the prototype
style, health-check page, lint/format, .env.example with names only
(including Supabase, R2 and AI three-settings names), .gitignore
covering .env.local, README run instructions. No backend, no auth, no
dummy medical content yet. Run the build, report in the PROMPTS.md
format with acceptance results, then stop and wait for my go-ahead.
```

## Step 2 — Supabase schema + security

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, CONNECTIONS.md,
BUILD-ORDER.md and PROMPTS.md. Do Step 2 only: connect Supabase per
CONNECTIONS.md (I will paste URL/anon/service-role keys into
.env.local myself; never ask for secrets in chat, never commit them;
service-role server-only). SQL migrations in supabase/migrations/ for
all Phase 1 tables in ARCHITECTURE.md section 3, pgvector enabled,
RLS default deny on every table. Use the resolved schema decisions:
content status enum is exactly draft / waiting_for_checking /
published / hidden / removed everywhere; profiles has account_status
(active/suspended) plus Name, WhatsApp, college, university, year;
free_preview is one row per item (kind mcq/note, item_id, position)
holding exactly the admin-chosen fixed 10 MCQs + 2 notes; notes model
is clean — one notes table for lecture/revision PDFs (separate PDF per
topic) and textbook_chapters for chapter PDFs linked to topics via
chapter_topics with per-topic page range, no duplicated file rows;
MCQ related notes come from the MCQ's topic by default, with an
optional mcq_note_links table only for a specific note/page override.
Seed structure only: 1st year, Block A (Foundation, Blood), Block B
(MSK), Block C (CVS, Respiratory), six subjects per module incl.
Minors. No invented medical content. Turn off Supabase "Confirm
email" guidance in your report (email service is deferred). Proof
checks, all run and reported with actual results: migrations apply
cleanly; RLS on every table; anon reads nothing private; free student
reads only preview set; paid reads published paid content; student
cannot select mcq_options.is_correct/explanations pre-submission;
author cannot publish own content at DB/server level. Report, stop,
wait for my go-ahead.
```

## Step 3 — Auth, signup fields, plans, device limit

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, DESIGN.md, BUILD-ORDER.md
and PROMPTS.md. Do Step 3 only: direct signup asking exactly Name,
email, WhatsApp number, college, university, year (plus password),
login, onboarding, profiles/roles, account_status suspended check on
login, subscription state server-side, expiry drops to Free keeping
progress, device limit 1 laptop + 1 mobile/iPad with clear refusal and
sign-out-old-device flow. Email-sending service is deferred: signup
and login must work without it, env-gated placeholders only. Proof
checks: signup stores all six fields on the profile; new user lands
on Free preview; second laptop refused while one laptop + one mobile
is allowed; suspended account cannot log in; expired paid account
drops to Free; plan cannot be changed from the browser (tamper test).
Report in PROMPTS.md format, stop, wait for my go-ahead.
```

## Step 4 — Admin panel + R2 connection proof

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, CONNECTIONS.md,
ADMIN-PANEL.md, OPTIMIZATION.md, DESIGN.md, BUILD-ORDER.md and
PROMPTS.md, and look at admin-reference/. Do Step 4 only: admin portal
inside this same website at /admin (one login, server-side role check
on every admin route/action + MFA, students never see or access it
even by typing /admin), exactly five simple sections Home / Content /
Check & Publish / Students / Settings. Connect Cloudflare R2 per
CONNECTIONS.md (check for an existing private bucket first, suggested
cme-pakistan-files, never public; I paste R2 keys into .env.local
myself, server-only, never ask in chat). Build: hierarchy CRUD +
learning objectives; MCQ editor (full statement, options, per-option
explanations, image, public MCQ ID like CME-1042 assigned on first
publish and never reused); lecture-note PDF upload (separate PDF per
topic) and textbook chapter upload once with chapter-to-topic tick
mapping + per-topic page range; text/document PDFs only, direct
text-layer extraction on upload, no OCR, image-only PDF flagged;
statuses exactly Draft / Waiting for checking / Published / Hidden /
Removed; author cannot publish own content, reviewer publishes;
edit published content as new version; hide/restore; delete = hide
immediately then purge R2 object + extracted text/chunks after grace;
free-preview picker (fixed 10 MCQs + 2 notes); mock-exam creation;
bulk MCQ import with duplicate/missing-topic checks; Students section
with device reset, manual plan grant/extend, suspend/reactivate;
Settings with bank/Easypaisa + Talk number placeholders (may stay
empty), team roles; connection status on Admin Home (Database / R2 /
AI); audit log. R2 proof checks, all run with actual results: admin
uploads one test lecture-note PDF, object appears in R2 bucket and
notes row with R2 key appears in Supabase; paid test student can open
it, free test student refused before any presigned URL is issued;
presigned URL expires and unsigned bucket URL errors; deleting the
test note hides it at once and purges the R2 object after a short
test grace value; replaced MCQ image deletes the old R2 object;
student opening /admin is refused server-side with no admin data;
author draft -> cannot publish -> reviewer publishes -> appears in
topic hub; chapter ticked to topic shows only its page range. Remove
all test content afterwards. Report, stop, wait for my go-ahead.
```

## Step 5 — Student site

```text
Read CLAUDE.md, SYSTEM.md, DESIGN.md, ARCHITECTURE.md, BUILD-ORDER.md
and PROMPTS.md, and look at prototype-reference/. Do Step 5 only:
student core in the V4 prototype design — light dashboard
(today/progress/continue/streak), Block -> Module -> Subject -> Topic
browse (six subjects incl. Minors), topic hub, Notes tab
(textbook/lecture/revision listings), free-lock states everywhere
(premium visible but locked, Free uses no AI at all), search
(titles-only for locked content), bookmarks, Talk to a real person
from settings, floating doctor robot shell (locked on Free -> Plans).
Proof checks: free user sees fixed preview + locks and cannot reach
locked content via URL, search or API; paid user sees full structure;
mobile layout verified at phone width with bottom navbar; empty /
coming-soon states present; no Phase 2 screens or copy anywhere.
Report in PROMPTS.md format, stop, wait for my go-ahead.
```

## Step 6 — MCQ modes (Tutor palette / Open notes / MCQ ID)

```text
Read CLAUDE.md, SYSTEM.md, DESIGN.md, ARCHITECTURE.md, BUILD-ORDER.md
and PROMPTS.md, and look at
prototype-reference/tutor-mode-corrected-reference.webp. Do Step 6
only: QBank, Quiz Builder (paid, cross-module select, count/mode/pool,
existing bank only, never generates MCQs) and Mock Exams (server
timer, autosave/reconnect, palette, no help during exam, server
grading, instant results + review). Tutor mode layout exactly: LEFT
question palette/attempts grid (total MCQs numbered, current
highlighted, answered/wrong/bookmarked states, progress + timer),
MIDDLE MCQ with explanation ONLY after an option is selected, RIGHT
"Open notes" button first — Lecture/Textbook notes tabs panel only
after clicking it, never notes on both sides, never open by default;
mobile same flow. Every MCQ shows its unique public MCQ ID (CME-1042)
for error reports and admin search; related notes come from the MCQ
topic unless a specific mcq_note_links override exists. Practice mode
answers + explanations at end only. Robot hidden in Practice and
Mock. Record flag/bookmark/confidence/assisted (opening notes before
answering = assisted) and lean attempt rows (IDs + answers only).
Proof checks: layout matches corrected reference; explanation hidden
until selection; palette states and jump-to-question work; MCQ ID
visible and admin-searchable; answer keys and explanations absent
from network payloads before submission (inspect and show evidence);
server grading correct; mock refresh restores answers + remaining
time and device-clock change does not extend it; Quiz Builder mixes
subjects across modules; free user locked out of builder/mocks/full
bank; wrong-only retry works. Report, stop, wait for my go-ahead.
```

## Step 7 — Notes PDF viewer (page range) + progress

```text
Read CLAUDE.md, SYSTEM.md, DESIGN.md, ARCHITECTURE.md,
OPTIMIZATION.md, BUILD-ORDER.md and PROMPTS.md. Do Step 7 only:
in-site PDF viewer via short-lived presigned R2 URLs issued only
after server plan check, no download button and no direct bucket
links; lecture notes show only that topic's PDF; textbook notes show
only the page range set for that topic, server-enforced so no URL
leaks the whole chapter; highlight text selection wired for Step 8
Ask AI; compressed/lazy page loading for slow mobile internet. Plus
progress: topic complete only when notes AND MCQs both done, syllabus
tracker total/block/module/subject/topic %, basic progress (scores,
correct/wrong, today, weak topic names), daily streak on PKT dates.
Proof checks: free user cannot open locked PDF via URL/API and no
presigned URL is issued; paid user reads in-site; presigned URL
expires; textbook viewer cannot reach pages outside the set range;
notes-only does not complete a topic, both done does; tracker
percentages roll up correctly; streak respects PKT midnight; throttled
mobile load checked. Report, stop, wait for my go-ahead.
```

## Step 8 — AI layer (provider-agnostic)

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, OPTIMIZATION.md,
AI-TEST-PACK.md, BUILD-ORDER.md and PROMPTS.md. Do Step 8 only: AI
layer with exactly three settings (API key, provider base URL, model
name) in server env, swappable with no other code change; chunking +
embeddings (pgvector) + keyword hybrid retrieval over published CME
material only (hidden/removed content leaves AI chunks); entitlement
check before retrieval and before serving cached answers; exact-match
cache only (never semantic/fuzzy), every question counts toward the
limit even on cache hit; limits Monthly 10/day + 200/month, Yearly
30/day + 600/month, Free zero; queue with Yearly priority; doctor
robot chat with sources + limit counter, locked on Free -> Plans,
hidden in Practice/Mock; Highlight Ask AI; explain-after-wrong;
short answers by default, refuse clearly when answer is not in CME
material, never diagnose/treat. Empty AI settings -> clear
unavailable state, rest of site unaffected. Proof checks with a test
provider I configure in .env.local (never ask for the key in chat):
answers cite CME sources; out-of-material question refuses; free user
cannot call AI via UI or API; counters decrement and block at caps;
identical repeat served from cache yet still counts; hyper/hypo-style
near-duplicate does NOT hit cache; swapping the three settings
changes provider with no other code change. Final model is chosen
only after AI-TEST-PACK.md passes — do not pick one now. Report,
stop, wait for my go-ahead.
```

## Step 9 — Payment

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, ADMIN-PANEL.md,
OPTIMIZATION.md, BUILD-ORDER.md and PROMPTS.md. Do Step 9 only: Plans
page (Free preview / Monthly Rs 500 / Yearly Rs 1,500, no Phase 2
features in copy), bank + Easypaisa details from admin Settings with
clean empty state while placeholders are unset, screenshot +
transaction ID upload (screenshot private in R2), pending-verification
state, admin Students payment queue one-click verify/reject with
reason, idempotent unique transaction ID, activation sets correct
plan/period, audit of who verified when, screenshot purged after
retention (default 30 days) while the payment record stays
permanently. Proof checks: duplicate transaction ID cannot activate
twice; screenshot alone without admin verification does not activate;
rejection shows reason + retry; activation/expiry correct; screenshot
purge proven with a short test retention value while record +
verifying admin remain; free/paid locks update immediately after
activation. Report, stop, wait for my go-ahead.
```

## Step 10 — Test, hardening, deploy

```text
Read CLAUDE.md, SYSTEM.md, ARCHITECTURE.md, CONNECTIONS.md,
OPTIMIZATION.md, BUILD-ORDER.md and PROMPTS.md. Do Step 10 only:
mobile/slow-internet pass, accessibility basics, rate limits,
error/empty states, settings/devices screen, full cheat test (answer
keys in payloads, locked content via URL/search/API, shared account /
device limit, suspended account, payment fraud / duplicate
transaction ID, admin access as student), load sanity designed for
1,000-1,200 users (indexes, pagination, lean attempt rows, log
pruning; audit/payment/attempt history never pruned), connection
status verified on Admin Home, then deploy to Vercel with env vars set
in Vercel settings (names listed for me, values never in chat or
git), domain attach only when I say so. Deferred until after the
build and not blocking: email-sending service, backup location +
restore test, Sentry — list them as pre-pilot decisions. Proof
checks: cheat-test checklist documented with pass/fail evidence for
every item; production build passes; deployed URL loads desktop +
mobile; pilot checklist ready (quiet soft launch, no public
announcement). Report, stop, wait for my go-ahead. Phase 2 starts
only after pilot.
```

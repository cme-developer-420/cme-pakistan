# CME Phase 1 — Real Build: Start Here

Prepared 18 Dec 2026 after prototype V4 was verified and Faizan decided:
team review skipped, build proper Phase 1 end to end, design stays as
the V4 prototype, functionalities and admin panel proper, AI model stays
swappable by three settings (key + provider address + model name).

## Folder rule

- This pack goes in a **new folder** for the real build (suggested:
  `cme-phase1`). The prototype folder stays untouched as reference.
- Unzip this pack into that folder, open Claude Code (Opus) there.

## Accounts do not block Step 1

Done 18 Dec 2026: Vercel setup complete; Supabase project
`cme-pakistan` created (Singapore region, Free plan, Healthy, no tables
yet — tables are Step 2); Cloudflare/R2 work reported done by Faizan
on 18 Dec night (bucket/API token existence unconfirmed, check at
Step 4). Exact Supabase + R2 connection steps and the proof checks for
each are in `CONNECTIONS.md`. Step 1 (scaffold +
design shell) needs none of these. Supabase is needed from Step 2,
R2 from Step 4 (admin PDF upload), Vercel only at deploy time. Do the
accounts alongside; do not wait for them to start.

Backend shape (detail in ARCHITECTURE.md): Next.js on Vercel, Supabase
for database + login + RLS, Cloudflare R2 private PDFs served by
presigned URLs after plan check, AI calls server-only so keys never
reach the browser, MCQ answer keys never sent before submission.

## ONE master prompt — paste once, Claude builds everything

Faizan does **not** paste ten prompts. Open `PROMPTS.md`, copy the
**⭐ MASTER PROMPT** at the top, paste it once into Claude Code
(Opus) in this folder. Claude then runs all ten steps itself in
order (scaffold → Supabase/security → auth → admin + R2 proof →
student site → MCQ modes → notes viewer → AI → payment →
test/deploy), with an internal checkpoint + proof tests after each
step, self-fixing failures, and a running `PROGRESS.md` log. It
stops only for secrets Faizan must paste into `.env.local`, account
actions only he can do, or a genuine blocker. The ten step prompts
in `PROMPTS.md` are an appendix/reference defining scope and
acceptance checks — not a manual sequence.

At the end Claude writes `FINAL-REPORT.md` and a project zip
without `node_modules`/`.next`/`.env.local`. Faizan sends that
report + zip for verification.

## Checkpoints are internal, not manual rounds

Claude checkpoints itself after every step (build + proof tests,
logged in `PROGRESS.md`, git commit) and keeps going. Faizan only
gets involved at the stop conditions in the master prompt and at
the final report + zip.
Admin panel is BUILD-ORDER Step 4, inside the same website at `/admin`
(one login, server-side role check + MFA, students never see/access it),
simple five-section format per `ADMIN-PANEL.md`
(Home/Content/Check & Publish/Students/Settings; reference images in
`admin-reference/`): hierarchy,
content upload with PDF text extraction, chapter-to-topic tick
mapping, author/reviewer separation, payment queue, audit log.

Locked 18 Dec 2026 night, do not miss: Tutor mode = LEFT question
palette/attempts grid + progress/timer, MIDDLE MCQ (explanation only
after an option is selected), RIGHT "Open notes" button first —
Lecture/Textbook notes tabs panel only after clicking it (never notes
on both sides, never open by default; reference
`prototype-reference/tutor-mode-corrected-reference.webp`); every MCQ
shows a unique public MCQ ID (`CME-1042`) for error reports and admin
search; textbook notes = related portion only (chapter PDF uploaded
once in admin, ticked to topics, page range set per topic, viewer
shows only those pages), lecture notes = separate PDF per topic.
Notes are text/document PDFs (diagrams/tables inside fine), viewed
in-site only, no download, **no OCR** — text extracted directly on
upload for search/AI/highlight Ask AI; AI unchanged. Direct signup
asks Name, email, WhatsApp, college, university, year. Email-sending
service, backup location and Sentry are deferred until after the
build — placeholders only, nothing blocks on them.

Locked 18 Dec 2026 night: `OPTIMIZATION.md` is required reading —
payment screenshots private in R2 and purged after retention (record
kept), storage hygiene, mobile speed, AI cost control, lean database
for 1,000–1,200 users, team time savers, hide-then-purge,
connection status on Admin Home (email service, backup location and
Sentry deferred until after the build).

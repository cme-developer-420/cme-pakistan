# CME Pakistan — Architecture

Stack is locked. Do not substitute services without Faizan's explicit say-so.

## 1. Stack

- **Next.js (App Router, TypeScript)** on **Vercel** — student site, admin
  panel, and server API routes in one app.
- **Supabase** — Postgres database, Auth (direct email signup), Row Level
  Security, pgvector for embeddings. Chosen over Firebase: relational data,
  SQL analytics, pgvector in the same DB, portable Postgres.
- **Cloudflare R2** — private bucket for PDFs and images; presigned URLs;
  zero egress. Files never in the database.
- **GitHub** — code. All accounts on the CME email, nothing personal.

No separate backend, queue service, or vector DB at the start. AI calls
only from the server, never from the browser. Own-server migration stays
possible later because the database is standard Postgres.

Scale: pilot small, then 150–200+ in 2–3 months; design must also hold
1,000–1,200 users if they arrive (Faizan, 18 Dec 2026) without a
rebuild — indexes, pagination, lean rows from day one. Free tiers carry
build/pilot/early months if attempt rows stay
lean (IDs + small numbers), files stay on R2, AI usage stays capped.
Paid triggers: Vercel Pro once charging/commercial; Supabase Pro on real
database-size (~350 MB) or backup need — not merely to prevent pausing
(team checks daily); email-sending service deferred until after the build (Faizan,
18 Dec 2026 night), as are backup location and error service (Sentry)
— placeholders only, nothing blocks on them; revisit before pilot /
public announcement;
provider spend cap + billing alerts behind all AI limits.

## 2. Accounts (state as of 18 Dec 2026 evening)

- GitHub: `cme-developer-420` (created, signed in). Code repo lives here.
- Supabase: org "cme-developer-420's Org", Free plan. Project
  `cme-pakistan` created 18 Dec 2026, Singapore region, Healthy.
  Database password is Faizan's; never in chat, code or this pack.
- Cloudflare: free account active, email verified. Faizan reported the
  Cloudflare/R2 work done on 18 Dec 2026 night (expected $0 inside the
  free tier, billing alert to confirm). Whether a bucket and API token
  already exist is unconfirmed — check first at Step 4, do not create
  duplicates. Exact connection steps and proof checks: `CONNECTIONS.md`.
  Code must handle R2 env vars being absent with a clear error, not a
  crash loop.
- Vercel: setup complete 18 Dec 2026. Hosting stays on Vercel.
- Domain: already bought; attach after development. Do not hardcode a
  domain; use `NEXT_PUBLIC_SITE_URL`.
- AI provider: **undecided.** Three settings only (section 6).

## 3. Database schema

Use SQL migrations in the repo (`supabase/migrations/`). Enable RLS on
every table, default deny. Indicative tables — keep names clear, add
`created_at`/`updated_at`, foreign keys, and indexes on lookup columns.

### Identity and plans
- `profiles` — id (auth user), display name, **WhatsApp number, college,
  university, year** (signup fields, locked 18 Dec 2026 night: Name,
  email, WhatsApp, college, university, year), role (student/author/
  reviewer/student_review/superadmin), created_at.
- `subscriptions` — student_id, plan (free/monthly/yearly), status,
  starts_at, ends_at, source payment_id. Current plan derived server-side.
- `payments` — student_id, plan requested, amount, method (bank/easypaisa),
  transaction_id (unique), screenshot R2 key, status
  (pending/verified/rejected), verified_by, verified_at, reject_reason.
- `devices` — student_id, device_class (laptop/mobile), device fingerprint
  hash, last_seen_at. Enforce 1 laptop + 1 mobile/iPad.
- `site_settings` — key/value for Talk number, bank/Easypaisa details,
  free bookmark limit, mock defaults. Admin-editable; empty = not supplied.

### Curriculum
- `years`, `blocks` (year_id), `modules` (block_id), `subjects` (module_id;
  six per module incl. Minors), `topics` (subject_id, title, order,
  learning_objectives text/jsonb, status). `profiles.account_status` (active/suspended) gates login; admin suspend/reactivate in Students.
- Keep topics independent enough that a future curriculum-order layer can
  reference them without moving content or progress.

### Content
- `notes` — topic_id (required), kind (master/revision, migration 0021), title, R2 key, page count, extracted_text,
  status (draft/waiting_for_checking/published/hidden/removed — final enum everywhere), plan_tag (free_preview/paid), author_id,
  reviewer_id, published_at, content_version.
- `textbook_chapters`, `chapter_topics` — closed on 23 Dec 2026: kept only as
  the record of what became Master Notes. No student access, nothing writes.
- `mcqs` — topic_id, **public_id** (unique, visible, format `CME-1042`;
  assigned on first publish, never changed, never reused; student error
  reports and admin search use it; separate from internal UUID), stem,
  image R2 key (nullable), key point and explanation diagram R2 key (nullable,
  0023; not granted to students, sent by the server after the answer),
  difficulty/source tags
  (nullable, team-supplied), status, plan_tag, author_id, reviewer_id,
  content_version.
- `mcq_options` — mcq_id, label, text, is_correct, explanation, order.
  **is_correct and explanations must never be selectable by students
  before submission** — enforce via RLS + server-only queries/views.
- `mcq_note_links` — optional specific note/page override per MCQ; default related notes come from the MCQ's topic. `mock_exams` — title, scope config, question count, time limit, status.
- `mock_exam_questions` — mock_id, mcq_id, order.
- `free_preview` — one row per item (kind mcq/note, item_id, position), admin-chosen fixed set of exactly 10 MCQs + 2 notes.

### Student activity (record from day one, lean rows)
- `attempts` — student_id, mcq_id, topic_id, chosen_option_id, is_correct,
  seconds, confidence, assisted, mode (tutor/practice/mock), area
  (qbank/quiz_builder/mock), session_id, created_at.
- `quiz_sessions` / `mock_sessions` — student, config, started_at,
  server deadline (mock), autosaved answers jsonb, submitted_at, score.
- `topic_progress` — student_id, topic_id, notes_done, mcqs_done,
  completed_at. Tracker percentages roll up from this.
- `bookmarks` — student_id, target type/id.
- `highlights` — student_id, note_id, selected text, page/anchor.
- `daily_activity` — student_id, date (PKT), counts; streak derived.
- `content_reports` — student, target (MCQ public_id quoted/shown),
  reason, status.

### AI
- `content_chunks` — source type/id (note/chapter), topic_id, chunk text,
  embedding vector (pgvector), content_version, plan_tag.
- `ai_usage` — student_id, date (PKT), feature (chat/highlight/explain),
  count; monthly rollup query. Enforce limits server-side before calling.
- `ai_cache` — exact-match key hash (normalised question + context/topic +
  source ids + content version + language + model/prompt version +
  entitlement scope), answer, sources jsonb, created_at. Clear on provider
  or prompt change.
- `ai_conversations` / `ai_messages` — optional history; store question,
  answer, sources, model name used. Never store secrets.

### Phase 2-ready (tables or reserved design, no UI in Phase 1)
- `flashcards` (topic_id, optional source note or mcq, type, front, back, status,
  author/reviewer), `flashcard_reviews` (student, card, FSRS state, due).
- `own_notes`, `study_plans`/`study_plan_days`, `ospe_stations`,
  `past_papers`, `gamification_points`. Create only when Phase 2 starts;
  Phase 1 schema must not block them.

### Audit
- `audit_log` — actor_id, action, target type/id, detail jsonb, created_at.
  Payment activation, publish, plan changes, settings changes all logged.

## 4. Security rules (non-negotiable)

- RLS enabled, default deny, on every table. Students read only published
  content their plan allows; free preview set only for Free.
- Answer keys/explanations: server-only until submission. Student-facing
  MCQ queries return stem/options/images without correctness.
- Grading, mock timer/deadline, plan checks, AI limit checks: server-side.
- Premium entitlement checked **before** AI retrieval, before serving
  cached AI answers, and before issuing presigned R2 URLs.
- R2 bucket private. Presigned URLs short-lived (minutes). No public
  bucket, no guessable file paths as protection.
- Secret keys (Supabase service role, R2 secret, AI key) server-only env
  vars; never `NEXT_PUBLIC_*`, never in client bundles or commits.
- Admin routes behind role check + MFA; authors and reviewers cannot
  publish their own content, a superadmin can (triggers, migration 0024).
  Roles, the 30-day remembered device and the fresh code for sensitive
  changes are checked in the server and in the database (migration 0022).
- Answers are counted by a database trigger into `answer_days`; every
  dashboard and analytics number reads the same attempts and answer days.
- Rate limits on auth, AI, payment upload, search. Input validation on all
  uploads (type/size); screenshots and PDFs scanned/validated as feasible.
- Backup location, restore test and error service (Sentry) are deferred
  until after the build; decide and test before pilot / public
  announcement, not as a build step;
  load test for exam-season peaks before pilot expands.

## 5. Files and text extraction

- Notes are **text/document PDFs, not pictures of text** (diagrams,
  reference images, tables inside are fine). **No OCR pipeline.**
- Upload flow (admin): PDF/image → R2 private bucket → metadata row →
  text extraction **directly from the PDF text layer** →
  `extracted_text` → chunking → embeddings into `content_chunks`.
  No usable text layer → extraction failure flagged in admin, team
  re-uploads a text PDF.
- Extraction/indexing failures surface in admin with retry; unpublished
  until the team publishes.
- Student reading: server checks plan → presigned URL (minutes) →
  in-site viewer only. **No download.** 
  Browser caching headers set so repeat views are cheap; signed URLs
  still expire.

## 6. AI provider layer

One server-side module, e.g. `lib/ai/provider.ts`, exposing one function
used by chat, highlight, and explain-after-wrong. Configuration is exactly
three settings:

- `AI_API_KEY`
- `AI_BASE_URL` (provider address, OpenAI-compatible chat endpoint)
- `AI_MODEL` (model name)

Rules:
- No hardcoded model/provider anywhere else. Empty settings → clear
  "AI not configured" error to admins; students see AI unavailable, site
  keeps working.
- Retrieval (keyword + pgvector) and prompt construction are provider-
  independent. Prompt includes: material-only rule, refusal sentence,
  answer shape/length mode, language matching, source citation format,
  no diagnosis/treatment.
- Exact-match cache checked after entitlement + limit accounting rules in
  SYSTEM.md; cache hits bypass provider queue; every question counts.
- Queue with Yearly priority over Monthly when provider concurrency is
  limited; timeouts and retries bounded; provider spend cap + alerts.
- Switching provider = change three settings, clear `ai_cache`, re-run
  `AI-TEST-PACK.md`, then serve. Embeddings model is a separate setting
  (`EMBEDDINGS_*`) — changing it requires re-indexing; do not conflate
  with the answer model.

## 7. Environment variables (names only)

See `.env.example`. Groups: site URL; Supabase URL/anon/service-role;
R2 account/bucket/access keys/endpoint; AI three settings; embeddings
settings; SMTP/email placeholders (sending service deferred until
after the build); contact number placeholder.
Real values live in Vercel/Supabase dashboards and local `.env.local`
(gitignored), never in the repo.

## 8. Cost discipline

Free tiers first; caps and queues instead of surprise bills; cache-first
AI; precompute summaries once (Phase 2) and serve everyone; small AI
context with capped answer length; usage recorded per student/feature;
one pinned answer model once chosen so quality stays consistent.
Planning estimates (not promises): running cost roughly $55–90/month once
paid tiers start; AI bounded by approved limits + cache + spend cap.

## 9. Optimization implementation notes

See `OPTIMIZATION.md`. Schema/job implications: `payments` keeps
student, amount, plan, method, unique transaction_id, status, decision
timestamps and verifying admin permanently, plus `screenshot_r2_key`
and `screenshot_purge_after` (key cleared after purge); a scheduled,
idempotent, logged cleanup job purges expired payment screenshots,
removed-note files/text/chunks, replaced MCQ images and abandoned
uploads, surfacing failures on Admin Home. Attempts store IDs + answers
only; summaries precomputed; operational logs pruned, audit/payment/
attempt history never pruned. Upload pipeline compresses images and
extracts PDF text/prepares pages; dashboard summaries short-cached per
student. Backup location + restore test deferred until after the
build (decide before pilot); connection-status checks for
database/R2/AI feed Admin Home.

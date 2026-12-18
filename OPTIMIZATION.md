# CME Pakistan — Optimization Rules (locked 18 Dec 2026 night)

These are build requirements, not later polish. Apply them in the
relevant BUILD-ORDER step and prove them in that step's acceptance checks.
Goal: fast on mobile/slow internet, low storage and AI cost, light
database, less team work, and no silent data loss — designed to hold
1,000–1,200 users if they arrive, without a rebuild.

## 1. Payments: screenshot lifecycle

- Student uploads payment screenshot + transaction ID. Screenshot goes to
  a **private Cloudflare R2** object (never public, never in `public/`,
  never a permanent URL). Admin sees it only inside Admin → Students →
  Payments to check, through a short-lived signed link after role check.
- Admin verifies against the receiving bank/Easypaisa account —
  screenshot alone is not proof — then one-click Verify activates the
  plan, or Reject with a reason. Duplicate transaction ID can never
  activate twice.
- After verification, keep the screenshot only for a short retention
  period (config constant, default 30 days, labelled to-confirm), then
  a scheduled cleanup deletes the R2 object and clears the screenshot
  key. Rejected screenshots follow the same retention then purge.
- The **payment record stays in the database permanently**: student,
  amount, plan, method, transaction ID, submitted date, decision,
  decision date, and verifying admin. This is the audit/dispute record;
  deleting the screenshot never deletes the payment history.
- Acceptance: verified payment → plan active → after retention (test
  with a short test value) screenshot object gone from R2, payment row
  and audit entry still present; student cannot fetch another student's
  screenshot by guessing a link.

## 2. Storage hygiene (R2 never fills with junk)

- Deleting/removing a note: hide first (Removed list, restorable), then
  after the grace period purge the R2 PDF, extracted text and AI chunks.
- Replacing an MCQ image (or note file) deletes the old R2 object once
  the new version is saved/published; no orphaned old images.
- Payment screenshots purge per section 1. Failed/abandoned uploads are
  cleaned by the same scheduled job.
- Cleanup job is idempotent, logged, and reports failures on Admin Home
  instead of failing silently. Storage usage is visible to Faizan
  before free-tier limits are approached (billing alert stays on).

## 3. Speed, especially mobile

- Compress/resize images on upload (MCQ images, screenshots) to the
  size actually displayed; reject oversized files with a plain message.
- PDFs are text/document files (not pictures of text): extract text
  **directly from the text layer on upload — no OCR**; prepare page
  rendering/thumbnails in
  advance where feasible, lazy-load pages — a student on mobile data
  never downloads a whole chapter to read page one.
- Cache static assets and dashboard/summary data (streak, tracker %,
  continue-studying) with short-lived server cache, invalidated when
  the student's own activity changes it. Never cache one student's
  private data for another.
- Paginate long lists (MCQs, students, payments); index the columns
  lists filter/sort by. Test key screens on a throttled mobile profile.

## 4. AI cost control

- **Exact-match cache only** (full key per ARCHITECTURE.md); cache hits
  bypass the provider queue but still count toward the student's limit.
  Never semantic/fuzzy cache.
- AI answers only from **published** CME material; hiding/removing a
  source removes it from retrieval and invalidates its cached answers.
- Short default answers — only as much as asked; longer only on request.
  Small retrieved context, capped answer length.
- When a limit is reached, show a clear plain message with when it
  resets; never a silent failure or a generic error. Free plan: AI
  visible but locked, zero use.

## 5. Light database at 1,000–1,200 users

- Attempt rows store IDs + chosen option + correctness + seconds +
  confidence/assisted flags only — never copies of question/option text.
- Summaries (tracker %, streak, weak topics) are precomputed/updated
  incrementally, not recalculated by scanning all attempts per page load.
- Old operational logs (cleanup runs, connection checks, expired
  sessions/tokens) are pruned on a schedule. Audit, payment and attempt
  history are NOT pruned.
- Indexes + pagination from day one; load sanity in BUILD-ORDER Step 10
  is sized for 1,000–1,200 users even though the pilot is smaller.

## 6. Team time savers

- MCQ bulk import with a validation report (bad rows listed, good rows
  imported as drafts, nothing auto-published).
- Textbook chapter uploaded once, ticked to many topics, page range
  set per topic — never re-upload per topic.
- One-click payment verify/reject from the queue (screenshot, amount,
  transaction ID and student on one screen; phone-usable).
- Admin Home shows only what needs attention today; no chart dashboards.

## 7. Safety defaults

- Every delete = hide first, restore possible, purge later. Confirm
  destructive actions with the effect in one plain sentence.
- Author ≠ reviewer: nobody publishes their own content.
- Backup location is **deferred until after the build** (Faizan,
  18 Dec 2026 night), like the email-sending service and error service
  (Sentry): placeholders only during the build, decide + demonstrated
  restore before pilot; last-backup date shown in Admin Settings/Home
  once set up.
- Connection status on Admin Home in plain words — Database / File
  storage (R2) / AI: Connected or Not set up yet — so the team can see
  data is actually connected without depending on Faizan.

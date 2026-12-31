# CME Pakistan — Admin Panel (simple spec, locked 18 Dec 2026 night)

The team is non-technical. The panel must feel like a simple office desk,
not a developer tool. **Five sections only. Plain words. One clear flow
per job. No extra dashboards, charts or settings screens.**

If a job below needs a new screen, it is probably designed wrong — put it
inside one of these five sections instead.

## Approved portal structure (Fizzy, 18 Dec 2026 night)

The admin portal is **inside the same CME website at `/admin`** — not a
separate website or separate login. One website, one login: an admin
account sees the student site plus the admin portal; a student account
sees only the student site. This is enforced by a **server-side role
check on every `/admin` route and admin API/action** (plus MFA), not by
merely hiding links: a student typing `/admin` is refused and never sees
admin screens or data. Same navy theme/fonts as the student site, with a
clearly distinct admin layout so the team knows where they are.

Reference images (visual standard for layout/simplicity; dummy data in
them is not content): `admin-reference/01-home.webp`,
`admin-reference/02-content.webp`,
`admin-reference/03-check-and-publish.webp`,
`admin-reference/04-students.webp`. Settings has no reference image;
build it in the same clean style.


## The five sections (exact sidebar labels)

1. **Home** — "What needs attention today" only: payments to check,
   content waiting for review, student reports, notes that failed to
   process, content attached to no topic. Each item is one tap to the job.
   Also shows connection status in plain words (Database / File storage
   R2 / AI: Connected or Not set up yet) so the team can see data is
   actually connected. No charts, no counts-for-decoration.
2. **Content** — everything students study: structure, topics, MCQs,
   Master Notes, Revision Notes, mock exams,
   free preview picker.
3. **Check & Publish** — review queue. Author sends for checking;
   a different person approves or sends back with a note. A superadmin may
   also check and publish their own work (Faizan, 24 Dec 2026).
4. **Students** — student list, plan/expiry, payments to verify,
   device reset, student reports (by MCQ ID), support notes.
5. **Settings** — Talk number, bank/Easypaisa details, free preview
   (also reachable from Content), team members & roles, activity log,
   connection status (database / file storage / AI: working or not).

## Every Phase 1 admin job, and its one flow

### Content
- **Structure:** Year → Block → Module → Subject → Topic. Years, blocks,
  modules and subjects are **fixed** (Faizan, 24 Dec 2026): nobody, not even a
  superadmin, can add, rename, move, hide or delete one, and no server action
  writes to them. The team works with topics: add / rename / reorder (arrows) /
  hide / delete, all on the Structure & topics screen. Deleting a topic that
  has content is blocked with a plain message that names what is inside; hide
  it instead. Each topic shows whether it has Master Notes, Revision Notes or none. Six subjects per module incl. Minors.
- **Topic:** add topic under a subject; learning objectives typed on the
  topic itself (no separate screen).
- **Add MCQ:** pick topic first (search by name), then question, options
  A–D (allow E), mark correct, explanation for EVERY option (detailed for the
  correct one, one or two lines for the others), optional picture in the
  question, optional diagram in the explanation, optional key point, Save as draft / Send for checking. Public ID `CME-1042` is
  assigned automatically on first publish — team never types it.
  Search box at top of Content finds any MCQ by ID, word, or topic.
- **MCQs from Word (24 Dec 2026):** open the topic → Import MCQs from Word →
  download the template once → choose the document → Check the document → read
  the preview (each question as students will see it, errors named per
  question) → Import as drafts → send the drafts for checking. Error
  questions are skipped; correct them in Word and import the same document
  again, what is already in the topic is recognised as a duplicate.
- **Bulk MCQs from Excel/CSV** stay on the same page: upload →
  preview table with problems marked (duplicate, missing topic, missing
  explanation) → fix or skip rows → import as drafts. Nothing imports
  straight to published.
- **Flashcards:** open the topic → Add a flashcard → front, back, optional
  picture, optional link to its notes or question → draft / send for checking.
  No AI and no daily-number setting: the limits are fixed in code.
- **Files over 2 MB** (Word, PDF, pictures) go up in parts by themselves,
  because the host refuses larger requests.
- **Notes:** open the topic → Add Master Notes or Add Revision Notes →
  title → upload the PDF (one note, one topic) → draft / send for checking. Notes are
  **text/document PDFs, not pictures of text** (diagrams, reference
  images, tables inside fine); text is extracted directly on upload —
  **no OCR**. Processing status shown in plain words: "Preparing… /
  Ready / Failed — try again" (retry button). "Failed" includes a PDF
  with no usable text layer: team re-uploads a text PDF.
- **Edit, replace or move notes:** one form (kind, topic, title, new PDF).
  For published notes the change waits to be checked and published; students keep
  the old version until then. The replaced PDF is deleted. Search text and AI
  passages follow at once on publish, move, hide and delete.
- **Mock exams:** Content → Mock exams → New mock: name, pick scope
  (block/module/subject/topics), number of questions, time, then either
  auto-pick from published MCQs in scope or hand-pick; preview count
  available; publish/hide. (This job was missing from earlier docs.)
- **Free preview:** Content → Free preview: choose exactly 10 published
  MCQs + 2 published notes; counter shows "7 of 10 chosen"; Save.
  Changing it replaces the set for all free students at once.
- **Edit published content:** editing creates a new version; students keep
  seeing the old published version until the edit is checked & published.
  MCQ ID never changes. Attempt history stays linked.
- **Remove content:** Hide from students (immediate) → item moves to
  "Removed" list in Content → restore within grace days, or delete
  permanently, which also purges the R2 file + extracted text/AI chunks.
  Same for MCQ images. Removed MCQ IDs are never reused.
- **Orphans:** Home warns "3 items attached to no topic" → tap → fix by
  picking a topic or removing.

### Check & Publish
- Queue list: title, kind (MCQ/notes/chapter/mock), topic, author, date.
- Open item → see it exactly as students will → **Publish** or
  **Send back** with a short note. Authors and reviewers cannot publish
  their own work: their own items simply do not show a Publish button. A
  superadmin can (server and database check the role, migration 0024).
- Bulk-imported drafts appear here grouped by import batch; reviewer can
  approve a batch only after opening spot-checks (10%, at least 3; a superadmin too; no blind bulk publish
  of medical content without viewing — batch approve still records
  reviewer per item).

### Students
- **Payments to check:** list → open → screenshot + transaction ID +
  amount/plan side by side → **Verified — activate plan** or
  **Reject** with reason student will see. Same transaction ID can never
  activate twice (system blocks, plain message).
- **Student list:** search by name/email/college/university → signup
  details (WhatsApp, college, university, year), plan, expiry, AI usage today/
  month, devices. Actions: extend/grant plan manually (reason required,
  logged — for disputes/offline payment), reset devices (sign out both,
  logged), suspend/reactivate account (logged). No editing student
  progress or answers, ever.
- **Student reports:** list with MCQ ID quoted → tap opens that exact MCQ
  in Content to fix → mark report done / not an error. Fix goes through
  Check & Publish like any edit.
- **Talk to a real person** is a phone/WhatsApp number shown on site
  (Settings), not an inbox in the panel. No in-panel chat in Phase 1.

### Settings
- Talk number; bank account details; Easypaisa details (empty = payment
  page shows "details coming soon", never invented details).
- Team members (24 Dec 2026): real members only, with name, email and role.
  Superadmin (the founders): everything, and the read-only student preview. Author: topics, notes, MCQs, mocks,
  flashcards, sending for checking; nothing else. Reviewer: reads content,
  checks and publishes what others wrote. Student Review: reads notes, MCQs
  and flashcards in the panel and writes a report (correct or not, and what is
  wrong); no download, editing, publishing, students, payments or settings.
  Students, payments, device reset and promo codes are superadmin only. Only a superadmin changes roles, and every
  role, contact, payment or settings change asks for a fresh MFA code.
- MFA: a device may be remembered for 30 days. The code is asked again on a
  new device, after a password change and after a role change.
- Activity log: who did what, when (publish, payment, plan change,
  settings, delete) — read-only list, plain sentences.
- Connection status: three plain lines — Database: Connected,
  File storage (R2): Connected / Not set up yet, AI: Connected /
  Not set up yet. No backup line (removed, 24 Dec 2026). This is how the team knows
  data is actually connected without asking Faizan. (Faizan's worry,
  18 Dec 2026: panel must not silently disconnect from site/R2/Supabase.)
- AI material control is automatic: only published notes/chapters feed
  the AI; hiding/removing content removes it from AI answers and cache
  for that source. No separate AI screen; failed processing shows on
  Home with retry. AI model/provider settings are env vars (Faizan only),
  never in the panel.

## Simplicity rules for the builder
- Sidebar = the five labels above, nothing else. Badges only for
  waiting payments / reviews / reports.
- Every form: one column, plain labels ("Question", "Correct answer",
  "Why is this correct?"), big Save button, autosave draft.
- Status words only: Draft / Waiting for checking / Published / Hidden /
  Removed. No technical words (no "CRUD", "entity", "sync", "bucket").
- Confirm before anything destructive; explain effect in one sentence.
- Works on a phone browser for payment checking and publishing.
- Acceptance: a non-technical team member can, without help, add an MCQ,
  upload a chapter and tick topics, publish after review, verify a
  payment, and find an MCQ by ID. Test this in BUILD-ORDER Step 4/10.

## Optimization in the panel (locked 18 Dec 2026 night)

Per `OPTIMIZATION.md`: payment screenshots are private (signed link,
admin-only), verified one-click in Students, then purged after the
retention period while the payment record (who, amount, date,
transaction ID, verifying admin) stays for audit/disputes. Replaced MCQ
images delete the old file; removed notes purge R2 after grace; cleanup
failures appear on Home. Bulk MCQ import reports bad rows and imports
drafts only; a chapter is uploaded once and ticked to many topics.
Delete always means hide first, purge later; author ≠ reviewer (except a superadmin);
Database/R2/AI connection status stays visible.

# CME Pakistan — System Specification (build detail)

Companion to `CLAUDE.md` (rules), `ARCHITECTURE.md` (stack/schema),
`DESIGN.md` (screens), `BUILD-ORDER.md` (sequence). Where this file says
**Decided**, build it as written. Where it says **Open**, use the
placeholder and report — do not invent.

## 1. Users and roles

- **Student** — free, monthly, or yearly plan. Studies, practises MCQs,
  reads notes, asks the AI (paid), tracks progress.
- **Admin — author** — creates/edits content as drafts. Cannot publish own
  content.
- **Admin — reviewer** — reviews and publishes content. Author and medical
  reviewer are separate roles; whoever writes cannot publish it themselves.
- **Admin — operations** — verifies payments, activates plans, sees student
  plan/expiry/usage, handles wrong-content reports. (Who holds this role is
  open; the panel must support it.)
- Admin accounts require extra verification (MFA). Every admin action is
  audit-logged with who and when.

Content ownership: all educational content, topic mapping, KMU learning
objectives, upload and publishing are the team's, through the admin panel.
Faizan builds the hierarchy and panel only. No content-entry shortcut may
bypass the panel.

## 2. Content organisation

Hierarchy: **Year → Block → Module → Subject → Topic.** KMU order.
1st year MBBS first (content ready):

| Block | Modules |
|---|---|
| Block A | Foundation, Blood |
| Block B | MSK |
| Block C | CVS, Respiratory |

Same six subjects in every module: Physiology, Anatomy, Biochemistry,
Histology, Embryology, Minors. Topics are module-specific.

- Topic is the core unit. Chapter is only an address inside textbook
  notes, never student navigation.
- **Topic hub**: opening a topic shows lecture notes, linked textbook-notes
  part, MCQs, counts, completion state. Missing resources show
  "coming soon", never as available. Phase 2 adds flashcards/past papers
  to the same hub.
- **Lecture notes are a separate PDF per topic** (locked 18 Dec 2026
night): the student opening a topic sees only that topic's lecture
PDF. **Textbook notes are the related portion only**, never the whole
book: the team uploads a textbook chapter PDF **once** in the admin
panel, ticks it to every topic it covers, and sets the **page range
for each topic**; the viewer shows only those pages for that topic,
enforced server-side. One upload, many topics — the team never cuts a
separate file per topic.
  Textbook notes appear inside their ticked topics automatically and in
  the Notes tab; lecture notes are read inside the website. Revision notes:
  third kind in the Notes tab. Homepage **Notes** tab holds all three.
- Every MCQ belongs to exactly one topic (plus subject/module/block via the
  hierarchy), so weak topics can be practised immediately.
- Topic completed = notes done AND MCQs done. This drives the tracker.
- Learning objectives are team-entered in admin and attached to topics.
- Content attached to no topic is flagged in admin so nothing is lost.
- Multi-university curriculum graph: not Phase 1. Topics stay independent
  records so another university's order can layer on later without rebuild
  or progress loss.

## 3. Plans, limits, accounts

| | Free | Monthly Rs 500 | Yearly Rs 1,500 |
|---|---|---|---|
| MCQs | Fixed preview 10 | Full bank | Full bank |
| Notes | Fixed preview 2 | Full | Full |
| Mock Exams / Quiz Builder | Visible, locked | Included | Included |
| AI tutor + Highlight Ask AI | **Zero use** | 10/day, 200/month | 30/day, 600/month |
| Tracker / basic progress | Basic | Full | Full |
| Streak | Yes | Yes | Yes |
| Talk to a real person | Yes | Yes | Yes |
| Phase 2 features | Visible, locked | Included at launch | Included at launch |

Free rules (Decided):
- Same fixed 10 MCQs + 2 notes for every free student; starting content of
  one subject in the first block; not rotating.
- Premium visible but locked, not sampled. Tapping a locked feature opens
  the plans page. Locked titles/counts may show; locked content never
  reachable via search, AI, API, or direct link.
- Free AI use is zero so free usage never consumes AI cost.

Account rules (Decided):
- **Direct signup** (locked 18 Dec 2026 night); one account per student.
  Signup asks for exactly: **Name, email, WhatsApp number, college,
  university, year** (plus password), stored on the profile and visible/
  searchable in admin Students.
- Email-sending service, backup location and error service (Sentry) are
  **deferred until after the build**: signup/login must not depend on an
  email service; verification/reminder email wiring waits. Revisit
  before pilot / public announcement.
- Plan, start, end, status stored server-side; browser never decides plan.
- Device limit **1 laptop + 1 mobile/iPad**, enforced on the server.
  A second device of the same class is refused with a clear message and a
  way to sign out the old device.
- Daily limits reset midnight Pakistan time.
- Expiry → Free automatically; progress, bookmarks, highlights, own notes
  (Phase 2), flashcard history (Phase 2) kept; premium locks until renewal.
- Expiry reminders 30 / 7 / 1 day before yearly expiry (email; sending
  service deferred until after the build — see ARCHITECTURE.md).

## 4. Phase 1 features in build detail

### 4.1 MCQ areas and modes

Three areas, same two modes everywhere:

- **Mock Exams tab** — ready-made exams, full exam feeling (see 4.3).
- **QBank** — whole bank in order: block → module → subject → topic.
- **Quiz Builder** (paid) — student selects blocks/modules/subjects/topics,
  mixing freely across modules (e.g. two subjects from one module plus more
  from another), chooses question count, Tutor/Practice mode, and question
  pool: new / previously wrong / bookmarked / mix. Selects from the
  existing bank only; **never generates MCQs**. Free students see it locked.

**Tutor mode layout (corrected and locked, Faizan 18 Dec 2026 night):**
desktop three panels — **LEFT question palette / attempts navigator**
(numbered grid of ALL questions in the session, e.g. 1–50; current
question highlighted; answered / wrong / unanswered / bookmarked states
in distinct colours; progress "12 of 50" + timer), **MIDDLE the MCQ**
(stem, options, Previous/Next; per-option explanation appears ONLY
after the student selects an option — never before),
**RIGHT side first shows only an "Open notes" button/option; the notes
panel (two tabs: Lecture notes | Textbook notes) appears ONLY after
the student clicks it** (flow locked, Faizan 18 Dec 2026 night).
Opening notes before answering counts as help = assisted attempt.
Notes are NEVER on both sides — the earlier prototype layout
(lecture notes | MCQ | textbook chapter) is superseded; do not rebuild
it. Reference image: `prototype-reference/tutor-mode-corrected-reference.webp`
(generated mockup with dummy data — layout reference only, its dummy
text/numbers are not content). Mobile: same flow — Question (with "Open notes" button; notes view
with Lecture|Textbook tabs only after tapping it) / Palette (grid
reachable without losing the current question). Practice and Mock keep their exam layout with the
same palette component; no notes there.
**Practice mode** (testing): exam-style; correct answers and explanations
only at the end.

**MCQ ID (locked, Faizan 18 Dec 2026 night):** every MCQ has a
visible unique public ID (format `CME-1042`), shown small on the
question screen in every mode. It is the handle students quote in
error reports, admin searches by it to open the exact MCQ, and attempt
history/versioning keeps referring to it when the MCQ is edited. The
public ID never changes once published and is never reused after
deletion; it is separate from the internal database UUID.
Every MCQ: stem, options (4 standard; schema must tolerate 5), image/
figure where needed, **explanation for every option** (why correct is
correct, why each wrong is wrong), related notes part. Student can flag,
bookmark, rate confidence. Help taken = assisted flag, recorded separately
from unassisted attempts. Correct answers never reach the browser before
submission; grading server-side. After a wrong answer, "explain further"
via AI counts in the AI limit.

Each attempt records: student, MCQ id, topic id, chosen option, correct/
wrong, seconds taken, confidence, assisted flag, mode, area, timestamp.
IDs and small numbers only — never copies of question text.

### 4.2 Topic hub study flow

Topic page: lecture notes, textbook-notes part, MCQ entry (Tutor/Practice),
counts, completion. Reading notes supports highlight + Ask AI (paid) and
saved highlights. Marking notes done + completing topic MCQs completes the
topic for the tracker.

### 4.3 Mock exams

Server-side timer (device clock cannot extend it), autosave, refresh/
reconnect restores answers and remaining time, question palette
(answered/unanswered/flagged), no notes/hints/AI during exam, server
grading, instant results: score, time taken, correct/wrong breakdown,
review with explanations after submission. Paid; free sees locked.
**Open:** mock scope, question count, time per mock type — make these
admin-configurable per mock with labelled defaults.

### 4.4 Notes reading

Lecture notes and textbook notes are **text/document PDFs** (not
pictures of text; diagrams, reference images and tables inside are
fine) viewed **inside the website only; no download feature**. Lecture
notes: separate PDF per topic, student sees only that topic's PDF.
Textbook notes: chapter PDF uploaded once, admin sets the page range
per topic, viewer shows only those pages (server-enforced; never expose
a URL that reveals the rest of the chapter). Files served from a private
R2 bucket via short-lived presigned URLs issued only after a server plan
check. On upload, text is extracted **directly from the PDF text layer**
for search, highlight Ask AI and the AI tutor — **no OCR**; a PDF with
no usable text layer is flagged in admin for re-upload as a text PDF.
AI chatbot / highlight Ask AI are unchanged. Free students: fixed
preview notes only; other titles visible, content locked.

### 4.5 AI tutor

Chat that answers **only from CME material** (lecture notes + textbook
notes), easy language, source shown on every answer. Not in material →
clear refusal, no guessing. No diagnosis/treatment, no general chat.

Flow: plan check **before** retrieval → hybrid retrieval (keyword for exact
terms like drug names + embeddings/pgvector for meaning and Roman Urdu) →
answer written from retrieved passages only → source attached → usage
counted. Highlight Ask AI sends the selected passage directly (no
retrieval) with modes: explain simply / exam points / example / follow-up;
saved highlights for revision; same limit.

Limits: Monthly 10/day + 200/month; Yearly 30/day + 600/month; Free zero.
Daily soft, monthly hard. Counter visible to the student.
Exact-match cache only: key includes normalised question, context/topic,
source ids + content version, language, model/prompt version, entitlement
scope. Recheck entitlement before serving a cached answer. Cache never
shown; every question counts. Queue instead of refusing when the provider
is slow/limited; cache hits bypass the queue; Yearly priority over
Monthly; short answers keep the queue moving.
Model/provider undecided — three settings only (see ARCHITECTURE.md).
Answer-length starting shape (to-confirm after AI-TEST-PACK.md): one-line
direct answer, 2–3 sentence reason, exam point if relevant, ~150-word
normal cap; "short" ≤2 sentences; "detail" ≤300 words; "exam points"
bullets only; highlight explains only that passage; match student language
(Roman Urdu in → Roman Urdu out). Refusal sentence: "Ye CME material mein
nahi mila." (final wording to-confirm with test results).

### 4.6 Topic search

Keyword + meaning-based search over topics/terms/notes. Locked results
show titles/counts only. Search must not leak locked content.

### 4.7 Bookmarks and wrong review

Bookmark MCQs and notes; review lists; wrong-only practice sessions.
Free: small bookmark limit (**Open:** exact number — config constant).
Full use paid.

### 4.8 Progress, syllabus tracker, streak

Phase 1 basic progress: mock scores, correct/wrong counts, today's
activity, weak topic names. **Syllabus tracker (Phase 1):** percentage at
total / block / module / subject / topic level, rolled up from topic
completion (notes + MCQs). Daily streak from day one, free for everyone.
Full analytics Phase 2 — but record seconds/confidence/assisted from day
one so Phase 2 can use it.

### 4.9 Talk to a real person

Website shows a CME number; founder talks to the student. No WhatsApp
community link, no in-app community. **Open:** the number — config
placeholder, empty state must not show a fake number.

### 4.10 Admin panel

Full simple spec: `ADMIN-PANEL.md` (five sections only: Home, Content,
Check & Publish, Students, Settings; plain labels; one flow per job).
Approved by Fizzy 18 Dec 2026 night: admin portal lives inside the same
website at `/admin`, one login, role-based **server-side** check on every
admin route/action (+ MFA); students never see or access it, even by
typing `/admin`. Reference images in `admin-reference/`
(01-home, 02-content, 03-check-and-publish, 04-students).
Summary:

- CRUD hierarchy (years/blocks/modules/subjects/topics), learning
  objectives, MCQs, lecture/textbook/revision notes; draft/publish states.
- Chapter upload + tick-to-topics mapping; long-chapter splitting support.
- Bulk MCQ import from spreadsheet with topic column; duplicate and
  missing-topic checks before publish.
- Tag content by plan (free preview vs paid); choose the fixed free
  preview set (10 MCQs + 2 notes) explicitly in admin.
- Payment queue: screenshot + transaction ID, verify, activate/reject,
  audit record.
- Student list: plan, expiry, usage; wrong-content reports queue.
- Orphan-content warnings; audit log; MFA for admins.
- Author ≠ publisher enforced by role.
- Mock exam creation (scope/count/time, auto or hand-picked questions,
  publish/hide) — in Content.
- Edit published = new version through review; old version stays live.
- Hide → Removed list → restore or permanent delete (purges R2 + AI text).
- Student actions: manual plan grant/extend with reason, device reset,
  suspend/reactivate — all logged; never edit progress/answers.
- Reports open the exact MCQ by public ID; fix via review.
- Settings: team members/roles (superadmin only), activity log,
  connection status (database/R2/AI) + last backup date.
- AI feeds only from published content; hide/remove also removes from AI.

## 5. Payments

1. Student picks Monthly Rs 500 or Yearly Rs 1,500.
2. Pays bank account or Easypaisa (**Open:** account details — admin-editable
   site settings, empty until supplied; never hardcode invented details).
3. Uploads screenshot + transaction ID.
4. Admin verifies amount/date/transaction ID against receiving account.
   Screenshot alone is not proof. Idempotent: same transaction ID cannot
   activate twice.
5. Admin activates; activation audit-logged (who/when/plan/period).
6. Student sees "pending verification" until decided; rejection shows a
   clear reason and retry path.

## 6. Phase 2 — design-ready, do not build in Phase 1

- **Flashcards:** AI drafts in batch in admin from notes/MCQ explanations;
  team reviews every card (approve/edit/reject); no unreviewed card reaches
  students; **students never create cards/decks**. One fact per card;
  types: Q&A, cloze, image label, comparison; linked to source note/MCQ;
  editing a note flags its cards; FSRS scheduling; Again/Hard/Good/Easy;
  daily new-card cap; no deck export; start high-yield topics.
- **Study planner:** calendar inside website only; student picks scope,
  finish date, minutes/day; uses exam weight, weakness, due revision, time
  left; buffer + mock days; missed days rescheduled within capacity or
  honestly reported as not fitting; plain logic, no AI; paid, locked free.
- **Own notes:** student notes attached to topics, private, kept after expiry.
- **Full analytics:** trends, weak/slow topics, time, readiness. Mastery
  rule: weak only after ≥5 distinct questions with accuracy <60%; below
  that "insufficient data". AI summary occasionally, pre-generated/cached.
- **OSPE:** stations, instructions, images, rubric, model answers, critical
  omissions, viva, timed mock circuit, answers hidden till end. Format
  settled in Phase 2.
- **Gamification:** points/badges/leaderboard from precomputed summaries;
  must motivate, not discourage weaker students.
- **Emergency study mode:** 24h/48h/7-day packs; high-weight + weak topics,
  important MCQs, flashcards, AI summary pre-generated per topic and
  cached; shows estimated minutes and what was left out; fully paid.
- **Past papers/recalls:** university/year/paper, original key and reviewed
  corrected key labelled separately from recalls and CME questions.
- **Not in Phase 2:** read aloud. No in-app community in any phase.

Schema must leave room for these (see ARCHITECTURE.md) without building UI.

## 7. Open items (placeholder, never invent)

AI model/provider; AI answer-length final rule; Talk number; bank/Easypaisa
details; mock scope/count/time defaults; free bookmark limit; payment/
support owners; flashcard first topics/reviewers; OSPE format/images;
planner behaviour details; gamification rewards; image sources/quality;
whether revision notes stay separate long-term; domain attach timing.

## 8. Optimization rules

`OPTIMIZATION.md` is part of this specification: payment screenshot
lifecycle (private R2 → admin verify in Students → purge after retention,
payment record kept permanently for audit/disputes), storage hygiene,
mobile speed (compression, prepared/lazy pages, dashboard cache), AI
cost control (exact-match cache, published-only, short defaults, clear
limit message), lean database rows and log pruning for 1,000–1,200
users, team time savers (bulk import, chapter tick mapping, one-click
verify), and safety defaults (hide-then-purge, author ≠ reviewer, daily
backup, connection status on Admin Home).

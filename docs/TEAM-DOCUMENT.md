# CME Pakistan — Clinicals Made Easy
## The Complete System, End to End
### A team document for Syed Usman Shah and Abdul Mohaimen Hayat, from Faizan — 17 December 2026

This document explains the whole CME system in simple words: what we are
building, how a student will use it, how the team will run it, what comes in
Phase 1, what comes in Phase 2, and what is deliberately left for later.
Every decision the team has locked is written here. Anything still open is
marked clearly as open, so nobody has to guess.

---

## 1. What CME is

CME Pakistan (Clinicals Made Easy) is one study platform for medical students
in Pakistan. Instead of scattered notes, separate MCQ books and random
videos, a student gets everything for overall studies in one place:

- A quality MCQ bank with explanations for every option
- Mock exams in a real exam environment
- Lecture notes, textbook notes and revision notes, organised topic by topic
- An AI tutor that answers only from CME's own material and shows its source
- A syllabus tracker that shows exactly how much is covered
- Later, in Phase 2: flashcards, a study planner, full analytics, OSPE
  material, emergency revision packs and past papers

We start with **1st year MBBS**, because its content is ready. The curriculum
order is the **KMU order**, the same across KP colleges.

**The order of work is fixed:**

**Phase 1 → pilot soft launch (small, quiet, no public announcement) →
Phase 2 → public announcement and marketing.**

Phase 3 ideas (lectures, live classes, mentoring) are only for later, if the
platform succeeds. They are not part of this document's promise.

## 2. The system at a glance

Four parts work together:

1. **Student website** — where students study: dashboard, MCQ areas, notes,
   AI tutor, tracker, plans.
2. **Admin panel** — where the team runs everything without touching code:
   content upload and review, topic mapping, payment verification, student
   accounts, wrong-content reports.
3. **AI tutor** — answers student questions from CME material only, with the
   source shown. It is a study helper, not a general chatbot, and it never
   diagnoses or treats patients.
4. **Payment and plans** — bank account and Easypaisa, verified by an admin
   before a plan is switched on.

Behind these sit the technical services, all on the CME email account,
nothing personal: the website is hosted on **Vercel**, the database and
student logins live in **Supabase**, files (PDFs and pictures) live in
**Cloudflare R2**, and the code lives in **GitHub**. The domain is already
bought and will be attached after development. Students never see any of
this; they only see CME.

## 3. How the content is organised

Everything follows one structure, the KMU order:

**Year → Block → Module → Subject → Topic**

For 1st year MBBS:

| Block | Modules |
|---|---|
| Block A | Foundation, Blood |
| Block B | MSK |
| Block C | CVS, Respiratory |

Every module carries the **same six subjects**: Physiology, Anatomy,
Biochemistry, Histology, Embryology and **Minors**. Only the topics change
from module to module.

### The topic is the centre

The website is organised **topic-wise, not chapter-wise**. A chapter is a
book's order; a topic is the student's study order. One chapter can contain
many topics, and one topic can span several chapters. So the topic is the
core unit, and everything hangs on it:

- Opening a topic shows everything for that topic in one place: lecture
  notes, the linked textbook-notes part, MCQs, counts and completion.
  Later it will also hold flashcards and past papers.
- If something is not ready yet, it shows as "coming soon" — never as if it
  were available.
- Textbook notes are uploaded chapter by chapter in the admin panel, and
  each chapter is ticked against the topics it covers. The chapter then
  appears inside those topics automatically. A long chapter can be split so
  each topic shows only its relevant part.
- Lecture notes are written and uploaded topic by topic.
- Every MCQ belongs to a topic, so a weak topic can be practised immediately.

### Names we use

For copyright safety, the names are fixed: books are called **textbook
notes** (the team's own prepared material) and notes are called **lecture
notes**. The homepage has a **Notes** tab holding all three kinds:
textbook notes, lecture notes and revision notes. Every topic also contains
its own textbook-notes part and lecture-notes part.

### When is a topic "complete"?

A topic counts as completed only when **both** its notes **and** its MCQs
are done. This one rule drives the syllabus tracker.

### Learning objectives and content control

KMU gives learning objectives; students mostly study topic-wise. All content
control is the team's, through the admin panel — including entering KMU
learning objectives, mapping topics, uploading and publishing. Faizan builds
the structure and the panel; the team decides and manages the content inside
it. The team uploads as much of the ready 1st-year content as it chooses.

### Other universities later

Linking every topic across all universities (a full curriculum graph) is
**not** built in Phase 1. The database is designed so each topic stands on
its own, which means another university's order can be added later on top of
the same topics, notes and MCQs — without rebuilding and without losing
student progress.

## 4. Plans: Free, Monthly, Yearly

There are three plans:

| | Free | Monthly | Yearly |
|---|---|---|---|
| Price | Rs 0 | Rs 500 / month | Rs 1,500 / year |
| MCQs | Fixed preview: same 10 MCQs for everyone | Full bank | Full bank |
| Notes | Fixed preview: same 2 notes for everyone | Full notes | Full notes |
| Mock Exams, Quiz Builder | Visible, locked | Included | Included |
| AI tutor + Highlight Ask AI | **Not usable at all** | 10 questions/day, 200/month | 30 questions/day, 600/month |
| Syllabus tracker, streak | Basic view | Full | Full |
| Phase 2 features | Visible, locked | Included when launched | Included when launched |

### The Free plan rule

Free is a **restricted preview only**. A free student sees the starting
content of **one subject in the first block**: the **same fixed 10 MCQs and
2 notes for every free student**, not a rotating daily set — rotation would
let someone collect the whole bank over a month.

Premium features are **visible but locked**, not sampled. A free student can
see that Mock Exams, Quiz Builder, full notes, analytics and the AI tutor
exist, but cannot use them; tapping one opens the plans page. In particular,
**free students cannot use the AI at all**, so free usage never wastes AI
cost. Locked titles and counts may be shown; locked content itself must
never be reachable through search, the AI, or a direct link.

### Plan rules that apply to everyone

- One account per student, **direct signup** asking: Name, email,
  WhatsApp number, college, university, year. (Email-sending service,
  backup location and error service are decided after the build.)
- The plan, start date, end date and status are stored on the server. The
  browser never decides a student's plan.
- Reminders go out before expiry (30, 7 and 1 day before yearly expiry).
- On expiry the account returns to Free automatically. Progress, bookmarks,
  highlights, own notes and flashcard history are kept; premium features
  lock until renewal.
- Daily limits reset at midnight Pakistan time.
- **Device limit: one account runs on 1 laptop + 1 mobile/iPad** — not two
  mobiles or two iPads — so a paid account cannot be shared around a class.

## 5. The student journey

1. **Sign up** directly (Name, email, WhatsApp, college, university,
   year) and the free preview opens immediately.
2. **See the dashboard**: what to study today, how much progress is made,
   and where to continue. The dashboard stays light — detailed numbers live
   in Analytics, not on the first screen.
3. **Study a topic**: read the lecture notes and the textbook-notes part
   inside the topic, highlight difficult parts and ask the AI (paid plans).
4. **Practise MCQs** in Tutor mode to learn, or Practice mode to test.
5. **Take mock exams** under exam conditions.
6. **Watch progress**: syllabus tracker percentages, streak, weak topics.
7. **Upgrade when ready**: pay by bank or Easypaisa, send screenshot +
   transaction ID, admin verifies, plan switches on.
8. **Talk to a real person** any time: the website shows a CME number and
   the founder talks to the student himself. There is no WhatsApp community
   link and no in-app community in any phase. The number will be added
   later.

The website works on laptop and mobile. Most students will be on phones, so
every screen is designed for mobile as well as desktop.

## 6. Phase 1 in detail

### 6.1 MCQ practice: three areas, two modes

MCQs live in three places, and every place offers the same two modes:

| Area | What it is |
|---|---|
| **Mock Exams tab** | Ready-made exams, full exam feeling |
| **QBank** | The whole bank in order: block, module, subject, topic |
| **Quiz Builder** (paid) | The student builds their own quiz from the existing bank |

**Tutor mode** is for learning: one MCQ at a time. The explanation
appears only after the student selects an option, and the related
notes stay hidden behind an "Open notes" button — the notes panel
opens only when the student clicks it. On desktop this is a
three-panel screen — question palette (all question numbers, current
highlighted, answered/wrong/bookmarked states, progress and timer) on
the left, MCQ in the centre, "Open notes" button on the right which
opens the notes panel with Lecture notes / Textbook notes tabs. On
mobile the same flow applies. Every
MCQ shows a small unique ID (e.g. CME-1042) so students can report an
error in a specific question and the team can find it instantly.

**Practice mode** is for testing: exam-style, with correct answers and
explanations shown only at the end.

Rules inside every MCQ:

- Each MCQ has an explanation for **every option** — why the correct option
  is correct and why each wrong option is wrong.
- Pictures and figures are included where a question needs them.
- The student can flag a question, bookmark it, and rate confidence.
- If the student took help, that attempt is recorded as "assisted",
  separately from unassisted attempts, so progress stays honest.
- Correct answers never reach the student's browser before submission;
  grading happens on the server.
- After a wrong answer, the student can ask the AI to explain further
  (counts in the AI limit).

### 6.2 Quiz Builder

The Quiz Builder is a **paid** feature. It does **not** generate new MCQs —
it selects from the existing MCQ bank only. The student picks blocks,
modules, subjects and topics, and can mix them freely: for example one or
two subjects from one module plus more subjects from another module. The
student also chooses how many questions, Tutor or Practice mode, and whether
questions should be new, previously wrong, bookmarked, or a mix. Every
question carries its per-option explanations and the related notes part.

### 6.3 Mock exams

Mock exams run in a real exam environment:

- The timer runs on the server, so changing the device clock cannot extend it.
- Answers autosave; a refresh or reconnect restores answers and remaining time.
- A question palette shows answered, unanswered and flagged questions.
- No notes, no textbook notes, no hints and no AI during the exam.
- Results are instant: score, time taken, correct/wrong breakdown.
- Mock exams are paid; free students see them locked.

Still to confirm by the team: mock scope (full subject, module or mixed),
number of questions and time allowed for each mock type.

### 6.4 Notes: lecture, textbook and revision

- **Lecture notes** are a **separate PDF per topic**, read inside the
  website; the student sees only that topic's PDF. There is no download
  feature; notes are viewed in the site only.
- **Textbook notes** are text PDFs uploaded chapter by chapter, once.
  The team ticks the topics each chapter covers and sets the **page
  range for each topic**; inside a topic the student sees only those
  pages, never the whole chapter/book. The homepage Notes tab also
  lists them.
- **Revision notes** sit in the Notes tab alongside the other two kinds.
- Notes are **text/document PDFs, not pictures of text** (diagrams,
  reference images and tables inside are fine). When a PDF is uploaded,
  its text is extracted directly, so search, highlight Ask AI and the
  AI tutor can use it. **No OCR** — a PDF without usable text is flagged
  for re-upload as a text PDF.
- Files open through short-lived signed links after a plan check, so links
  cannot be shared or guessed.
- Free students get only the fixed preview notes; the rest are paid, with
  titles visible only.

### 6.5 AI tutor (chatbot)

The AI tutor answers student questions **only from CME's own material** —
lecture notes and textbook notes — and explains concepts in easy language.

- Every answer shows its source: which note or chapter it came from.
- If the answer is not in CME material, it says so clearly. It does not guess.
- It does not diagnose or treat patients, and it is not a general chatbot
  for outside questions.
- How it works, in simple words: CME material is split into small passages
  and indexed by meaning and keywords. When a student asks, the system
  finds the right passages first, and the AI writes the answer from those
  passages only. A student's plan is checked **before** any material is
  searched, so premium content can never leak to free accounts.
- Limits: **Monthly 10 questions/day and 200/month; Yearly 30/day and
  600/month; Free zero.** Highlight Ask AI counts in the same limit. The
  daily limit is soft and the monthly limit is hard — this is how the AI
  bill stays bounded, especially in exam months when students study hardest.
- Repeated questions are answered from an internal saved-answer store
  (cache) to save cost. The cache is never shown to students, every question
  still counts against the limit, and it works only for the **exact same**
  question — never a similar one, because near-identical medical questions
  (for example hyper- versus hypo-) can have opposite answers.
- **The AI model is not chosen yet, on purpose.** Earlier candidates were
  set aside after testing. The system is built so the whole AI provider can
  be swapped by changing only three settings — API key, provider address
  and model name — with no change to the rest of the website. The final
  model will be tested before launch on real student-style questions:
  answer length as asked, Roman Urdu understanding, refusal when the answer
  is not in CME material, and medical traps like hyper/hypo. The exact
  answer-length rule will be locked after seeing those test answers; the
  aim is answers that are neither generic and over-long nor over-short —
  only as much as was asked.

### 6.6 Highlight and Ask AI

A student selects a difficult part of a note and taps Ask AI. The AI
explains that exact part, with choices: explain simply, exam points, give an
example, and follow-up questions. The selected passage goes directly to the
AI, so the answer is precise. Highlights can be saved for revision. This is
paid only and counts in the same AI limit.

### 6.7 Topic search

Students find content by searching topics and terms. Keyword search catches
exact terms like drug names; the meaning-based index catches reworded and
Roman Urdu questions. Locked results may show titles and counts, never
locked content — search must not become a back door.

### 6.8 Bookmarks and review

Students bookmark MCQs and notes and review them later, including questions
they got wrong and wrong-only practice sessions. Free students get a small
bookmark limit (exact number to confirm); full use is paid.

### 6.9 Progress, syllabus tracker and streak

Phase 1 shows basic progress: mock scores, correct/wrong counts, today's
activity and weak topic names. Full analytics come in Phase 2.

The **syllabus tracker** is Phase 1. It shows the percentage of syllabus
covered at every level: total, then each block, inside it each module and
subject, and inside each subject each topic — for example Block A 60%,
within it Physiology 50%, and within Physiology a topic at 70%. A topic
counts as covered only when both its notes and MCQs are done.

A daily **streak** runs from day one to build the study habit. It is free
for everyone, because habit is what later converts to paid.

### 6.10 Talk to a real person

The website shows a CME number; the founder talks to the student himself.
No WhatsApp community link, no in-app community. The number is added later.

## 7. Payments

Payment is manual and simple, the way students in Pakistan actually pay:

1. The student chooses Monthly (Rs 500) or Yearly (Rs 1,500).
2. The student pays into the **bank account or Easypaisa** (both are offered;
   account details will be added later).
3. The student uploads the **screenshot and the transaction ID**.
4. An admin checks the payment against the receiving account. **A screenshot
   alone is not proof** — amount, date and transaction ID must match.
5. Only then does the admin activate the plan. Every activation is recorded
   with who did it and when, so any dispute can be traced.
6. While waiting, the student sees a clear "pending verification" state.

## 8. Admin panel and who does what

The team runs CME from the admin panel. No code changes are needed for
content work. The panel is part of the same CME website (at `/admin`),
not a separate website: team members log in with their normal account
and see the panel because their account has an admin role; student
accounts never see it and cannot open it.

**What the panel does:** (five simple sections: Home, Content,
Check & Publish, Students, Settings)

- Add, edit and remove MCQs, lecture notes, textbook notes, revision notes
  and topics, with draft and published states.
- Enter and manage the full structure: years, blocks, modules, subjects,
  topics and KMU learning objectives.
- Upload textbook-note chapters and tick the topics each chapter covers.
- Import MCQs from a Word document, one for each topic, written like the
  template in the panel, with pictures. A preview names every mistake before
  anything is saved. A spreadsheet with a topic column works too.
- Tag content by structure and by plan (free preview vs paid).
- Verify payments and activate plans from a payment queue.
- See student plan, expiry and usage; handle wrong-content reports.
- Warn about content attached to no topic, so nothing gets lost.
- Record every admin action; admin accounts use extra verification.

**The review rule:** the author and the medical reviewer are separate
roles. Whoever writes content cannot publish it themselves. A different
person reviews and approves, and only then does it reach students.

**Who does what:**

| Work | Owner |
|---|---|
| All educational content: notes, MCQs, explanations, mapping, learning objectives, review | The team (Usman and Mohaimen), through the admin panel |
| Website, admin panel, structure, security, AI wiring, maintenance | Faizan |
| Payment verification and student support | To confirm who handles each |
| Talk to a real person | Founder |

## 9. Phase 2 in detail

Phase 2 is built after the Phase 1 pilot. The public announcement and
marketing happen only after Phase 2.

### 9.1 Flashcards

Flashcards are premium, team-made content:

- The team writes every card in the admin panel. No AI is used. A second
  person checks **every** card. No unchecked card ever reaches students.
- **Students never create their own flashcards.** The benefit is in
  reviewing cards, not making them, and student-made cards can carry errors.
  There is no "create custom deck" anywhere in CME.
- Each card tests exactly one fact: clear question on the front, concise
  answer with a short reason on the back. Card types: question-answer,
  cloze deletion (fill the blank), image label for anatomy/OSPE, and
  comparison cards.
- A card can link to its source note or MCQ; editing that note flags its
  cards for review.
- Review scheduling uses FSRS, the open-source scheduler behind Anki: hard
  cards return sooner, easy cards later, with a daily new-card cap so
  students are not overloaded. Students rate each card Again / Hard / Good /
  Easy.
- No full-deck download or export; daily limits stop the whole deck being
  extracted.
- Start with high-yield topics, not the whole library at once — team review
  time is the real limit, not generation cost.

### 9.2 Study planner (calendar)

The student chooses block, module, subject and topics, the date to finish
by, and available minutes per day. The system builds a daily plan in
calendar form, which the student can edit, arranging daily tasks. It uses
exam weight, weakness, due revision and time remaining, and reserves buffer
and mock days. Missed days are rescheduled within the remaining capacity;
if the plan cannot fit, it says so instead of silently overloading the
student. Everything stays **inside the website** — no outside reminders.
This is plain logic, no AI cost. Paid feature, visible but locked for free.

### 9.3 Students' own notes

Students create their own explanatory and revision notes, attached to
topics, alongside official notes. Own notes are private to the student and
are kept even after a plan expires.

### 9.4 Full progress and analytics

Trends over time, weak and slow topics (using the seconds-per-question
recorded since Phase 1), time spent, and a readiness indication. The
mastery rule is strict: a topic is called weak only after at least
**5 distinct questions with accuracy below 60%**. Below that it shows
"insufficient data" — never a false weak label. Mostly database
calculations; AI is used only occasionally for a summary in easy language,
prepared in advance and saved. Paid feature; free students keep basic
progress and weak topic names.

### 9.5 OSPE material

OSPE stations with candidate instructions, images, prompts, a marking
rubric, model answers and critical omissions, plus viva questions and a
timed mock circuit where answers stay hidden until the end. Paid feature.
The detailed OSPE format will be settled in Phase 2, not now.

### 9.6 Gamification

Points, badges and a leaderboard, built from precomputed summaries so the
site stays fast. Care is needed so leaderboards motivate rather than
discourage weaker students.

### 9.7 Emergency study mode

A short pre-exam revision pack for a **24-hour, 48-hour or 7-day** window:
high-weight topics, weak concepts, important MCQs, flashcards and an AI
summary, showing estimated minutes and what was left out. Summaries are
prepared per topic in advance and saved, not generated live per student, so
exam-night cost and load stay flat. Fully paid — this is the feature
students value most the night before an exam.

### 9.8 Past papers and recalls

Past papers with university, year, paper, original key and reviewed
corrected key — clearly labelled separately from student recalls and from
original CME questions. This is Phase 2 because key correction and
permission work would delay the Phase 1 launch.

### 9.9 What Phase 2 does not include

**Read aloud is not in Phase 2.** Whether it returns in a later phase is not
decided, and nothing in this document promises it. There is also no in-app
community in any phase.

## 10. Design direction

The wireframes shared so far are a **reference for direction**, and the
direction is right: navy blue theme with a sidebar layout, light content
area, the Block → Module → Subject → Topic flow, Tutor/Practice modes, the
three note types, Quiz Builder, Mock Exams and syllabus coverage.

To match the locked decisions, the final design will:

- Keep **all six subjects in every module, including Minors**.
- Show **free-plan locks** on every premium feature; the AI tutor is fully
  locked on Free.
- Have **no custom flashcard decks** — flashcards are team-reviewed only.
- Keep the **study planner in Phase 2**, out of the Phase 1 screens.
- Keep the **dashboard light**: today, progress, continue. Detail goes to
  Analytics.
- Use one final version of each screen, readable text sizes, and few, clean,
  correct diagrams instead of large decorative images on every card, so
  pages stay fast on student phones and slow internet.
- Cover **mobile screens** for everything, especially dashboard, MCQ/Tutor
  (tabs), and the notes reader.
- Include the screens the reference does not yet show: signup and
  onboarding, plans and payment (including pending verification), the AI
  tutor chat with its limit counter, search results, bookmarks, Talk to a
  real person, settings, empty states and error states — and the whole
  admin panel.

Phase 1 sidebar: Dashboard, MCQ Bank (QBank), Mock Exams, Quiz Builder,
Notes, Analytics, AI Tutor. Phase 2 adds Flashcards, Planner, OSPE and the
rest as they launch.

## 11. Technology, security and cost — in simple words

- **One website, one database.** Next.js on Vercel, Supabase for database
  and logins, Cloudflare R2 for files, GitHub for code. No separate
  complicated services at the start. All accounts are on the CME email.
- **Security rules:** correct MCQ answers never reach the browser before
  submission; grading, timers and plan checks happen on the server; premium
  files open through short-lived signed links after a plan check; premium
  access is checked before the AI searches any material and before any saved
  answer is served; secret keys stay on the server only; admin accounts use
  extra verification and admin actions are recorded.
- **Data recorded from day one**, because Phase 2 depends on it: every MCQ
  attempt (question, chosen answer, correct/wrong, seconds, confidence,
  assisted flag, topic), daily activity, bookmarks, highlights and AI usage.
  Attempt records store only IDs and small numbers, never copies of
  question text, so the free database lasts.
- **Cost discipline:** build, pilot and the first months run on free tiers
  with usage caps and queues instead of surprise bills. Paid tiers start
  only on agreed triggers — for example Vercel Pro once charging begins,
  Supabase Pro when database size or backups demand it. Files on R2 stay
  effectively $0 inside the free allowance at CME's scale. AI cost comes
  only from paid students, bounded by the daily/monthly limits, the
  exact-match cache and a hard spend cap with alerts. Estimates made during
  planning put total running cost after paid tiers start at roughly
  $55–90/month, which about 130 yearly students would cover; these are
  planning estimates, not promises, and the final AI model choice will
  confirm the AI part.

## 12. Build order and testing

1. Accounts ready on the CME email (GitHub, Supabase, Cloudflare, Vercel).
2. Foundation: structure, database, security, login with device limit.
3. Admin panel, so the team can start uploading content early.
4. Student website: dashboard, MCQ areas and modes, notes, tracker,
   search, bookmarks, plans and payment.
5. AI tutor and Highlight Ask AI, behind the three provider settings.
6. Testing: team testing as students, a cheat test (answer keys, locked
   content, shared accounts), mobile and slow-internet testing, exam-season
   load, and AI quality including Roman Urdu.
7. Pilot soft launch with a small group, fix what breaks, then Phase 2 in
   the same cycle, then public announcement.

## 13. Open items — still to decide or supply

These are open on purpose. Nothing here is invented:

- **AI model** final choice and test, and the exact answer-length rule
  after test answers are seen. Sample questions students actually ask will
  help the test.
- **Talk to a real person number** and **payment account details** (bank +
  Easypaisa) — added later.
- Mock exam scope, question count and time per mock type.
- Who verifies payments and who handles student support.
- Exact free bookmark limit.
- Which topics get flashcards first, and who reviews them.
- OSPE content format, station structure and image sources (Phase 2).
- How students actually plan before exams, so the planner matches real
  behaviour; what rewards students care about for gamification.
- Image and figure sources and quality standard for MCQs and notes.
- Whether revision notes stay a separate type long-term.

## Appendix A: Feature map

| Feature | Phase | Free | Monthly | Yearly |
|---|---|---|---|---|
| Fixed preview (10 MCQs + 2 notes) | 1 | Yes | — | — |
| QBank full bank, Tutor + Practice | 1 | Locked | Yes | Yes |
| Mock Exams | 1 | Locked | Yes | Yes |
| Quiz Builder | 1 | Locked | Yes | Yes |
| Lecture / textbook / revision notes | 1 | Preview only | Yes | Yes |
| AI tutor + Highlight Ask AI | 1 | No | 10/day, 200/mo | 30/day, 600/mo |
| Topic search | 1 | Titles only | Yes | Yes |
| Bookmarks and wrong review | 1 | Small limit | Yes | Yes |
| Syllabus tracker, basic progress | 1 | Basic | Yes | Yes |
| Streak | 1 | Yes | Yes | Yes |
| Talk to a real person | 1 | Yes | Yes | Yes |
| Flashcards (team-reviewed) | 2 | Locked | Yes | Yes |
| Study planner (calendar) | 2 | Locked | Yes | Yes |
| Own notes | 2 | Locked | Yes | Yes |
| Full analytics | 2 | Basic only | Yes | Yes |
| OSPE material | 2 | Locked | Yes | Yes |
| Gamification | 2 | Basic | Yes | Yes |
| Emergency study mode | 2 | Locked | Yes | Yes |
| Past papers and recalls | 2 | Locked | Yes | Yes |
| Read aloud | Not in Phase 2 | No | No | No |

## Appendix B: Words we use

- **Topic hub** — the one page where everything for a topic lives.
- **Tutor mode** — practise with explanations and notes as you go.
- **Practice mode** — exam-style; answers and explanations at the end.
- **Cache** — saved answers to exact repeated AI questions, invisible to
  students, used only to save cost.
- **Signed link** — a short-lived private link to a file, given only after
  a plan check, so it cannot be shared.
- **FSRS** — the spaced-repetition scheduler behind Anki; hard flashcards
  return sooner, easy ones later.
- **Pilot soft launch** — opening Phase 1 quietly to a small group first,
  before any public announcement.

## Appendix C: Keeping it fast, cheap and tidy

Payment screenshots are stored privately, checked by an admin, then
deleted after a short period — the payment record itself (who paid, how
much, when, transaction ID, who verified) is kept permanently for
accounts and disputes. Removed notes and replaced images are cleaned
out of storage so it never fills with junk. Uploads are compressed and
note pages load lazily so the site stays fast on mobile data. The AI
reuses exact repeated answers from a cache, answers only from published
material, keeps answers short by default, and says clearly when a
student's limit is reached. Student activity is stored leanly so the
system holds 1,000–1,200 users. The team saves time with bulk MCQ
import, uploading a chapter once and ticking it to many topics, and
one-click payment verification. Nothing is deleted instantly — hide
first, purge later — authors and reviewers never publish their own work
(a superadmin may), backups run
daily, and Admin Home always shows whether database, storage and AI are
connected. Detail: `OPTIMIZATION.md`.

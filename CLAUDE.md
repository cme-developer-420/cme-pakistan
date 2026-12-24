# CME Pakistan — Instructions for Claude Code

Read this file first, every session. Then read the file relevant to the
current step. Do not re-ask things decided here. Do not invent things marked
open — use the placeholder and report it.

## What this project is

CME Pakistan (Clinicals Made Easy) is a study platform for medical students
in Pakistan: MCQ bank with per-option explanations, mock exams, Master
Notes and Revision Notes organised topic-wise, an AI tutor
that answers only from CME material with sources, and a syllabus tracker.
Phase 2 adds flashcards, study planner, own notes, full analytics, OSPE,
gamification, emergency packs, past papers.

Sequence: **Phase 1 → pilot soft launch (quiet, small group) → Phase 2 →
public announcement.** Build Phase 1 now. Design the database so Phase 2
needs no rebuild, but do not build Phase 2 features in Phase 1.

Start content scope: **1st year MBBS, KMU order** (same across KP colleges).
Scale assumption: pilot small at first, but design must hold 1,000–1,200
users if they arrive (Faizan, 18 Dec 2026). Keep it simple and cheap.

People: Syed Usman Shah (founder), Abdul Mohaimen Hayat (co-founder, all
educational content), Muhammad Faizan Asim — call him **Faizan** — builds
all technology. Content is the team's job through the admin panel; Faizan
builds the hierarchy and the panel and never collects content from the team.

## Files in this pack

- `CLAUDE.md` — this file. Rules and locked decisions.
- `docs/SYSTEM.md` — end-to-end system behaviour: users, plans, every feature.
- `docs/ARCHITECTURE.md` — stack, database schema, security, AI provider layer,
  environment variables, accounts.
- `docs/CONNECTIONS.md` — exact Supabase + R2 connection steps, where each key
  comes from, and the proof checks that must pass at Steps 2 and 4.
- `docs/DESIGN.md` — navy theme, screens, layout, mobile rules, free locks.
- `docs/PROTOTYPE-REFERENCE.md` + `docs/prototype-reference/` — approved V4 design,
  primary visual reference; match it, do not copy dummy data/code.
- `WIREFRAMES-reference.pdf` — the team's 21-page wireframes. **Open and
  read it before building any screen.** It is the visual reference (navy
  sidebar, layout, card style, MCQ/Tutor/Notes/Analytics screens). Where
  it conflicts with locked decisions, locked decisions win — corrections
  are listed in `docs/DESIGN.md` (no custom decks, Minors present, free locks,
  planner Phase 2 only, lighter dashboard, mobile bottom navbar +
  floating doctor robot, readable text, no big AI anatomy images).
- `docs/BUILD-ORDER.md, docs/PROMPTS.md` — docs/PROMPTS.md starts with ONE master prompt Faizan pastes once; Claude then runs all ten steps autonomously with internal checkpoints (ten step prompts below it are appendix/reference only, their stop-and-wait lines overridden).
- `docs/ADMIN-PANEL.md` + `docs/admin-reference/` — approved admin portal: same
  website at `/admin`, one login, server-side role check + MFA, students
  never see/access it; five sections Home/Content/Check & Publish/
  Students/Settings; reference images 01-home, 02-content,
  03-check-and-publish, 04-students (Settings same clean style).
  **Follow this order. One step at a time. Stop and report after each step.**
- `docs/OPTIMIZATION.md` — locked optimization rules: payment screenshot
  retention/purge, storage hygiene, speed, AI cost, lean database,
  team time, safety. Acceptance criteria, not later polish.
- `docs/AI-TEST-PACK.md` — 20-question test any AI model must pass before serving
  students. Model-agnostic.
- `docs/TEAM-DOCUMENT.md` — the plain-language team version. Reference only;
  where it and this pack differ in detail, this pack wins for building.
- `README.md` — how to run, env setup, deployment.
- `.env.example` — variable names only. Never commit real values.

## Locked decisions — do not change, do not re-decide

### Stack
Next.js (App Router, TypeScript) on Vercel + Supabase (Postgres, Auth,
Row Level Security, pgvector) + Cloudflare R2 (private bucket, presigned
URLs) + GitHub. One app, one database. No separate backend, queue service,
or vector database at the start. Navy blue theme.

### Content structure
Hierarchy: **Year → Block → Module → Subject → Topic.** Topic is the core
unit; chapter is never student navigation.
1st year: Block A = Foundation + Blood; Block B = MSK; Block C = CVS +
Respiratory. Same six subjects in every module: Physiology, Anatomy,
Biochemistry, Histology, Embryology, **Minors**. Topics differ per module.
**Two kinds of notes only (locked, Faizan 23 Dec 2026): Master Notes and
Revision Notes.** Every note is one PDF, uploaded to exactly one topic; a
topic can have several. There are no lecture notes, textbook notes or
textbook chapters any more (old ones became Master Notes, migration 0021
and `scripts/convert-textbooks.mjs`). The sidebar has one entry, "Notes".
Notes are **text/document PDFs, not pictures of text** (diagrams,
reference images and tables inside the PDF are fine). **No OCR** —
text is extracted directly from the PDF text layer on upload for
search, highlight Ask AI and the AI tutor. If a PDF has no usable text
layer, flag it in admin for re-upload as a text PDF; do not build an
OCR pipeline. AI chatbot / highlight Ask AI are unchanged by this.
Every MCQ belongs to a topic. Topic completed = **notes AND MCQs both done**.
Names in the UI: **Master Notes**, **Revision Notes**, **Notes**.
No download feature — notes are viewed inside the website only.
Full multi-university curriculum graph is NOT Phase 1; keep topics
independent so another university's order can layer on later.

### Signup and deferred services (locked, Faizan 18 Dec 2026 night)
**Direct signup first.** Account creation asks for exactly: **Name,
email, WhatsApp number, college, university, year** (plus password).
Store these on the profile; admin Students shows/searches them.
**Deferred until after the build** — do not wire, buy or block any step
on these: email-sending service (own SMTP/Resend etc. for verification
and expiry reminders), backup location, and error service (Sentry).
Leave clean env-gated placeholders only; signup/login must work without
an email service. Revisit all three after the build, before pilot /
public announcement.

### Plans and limits
Three plans only:
- **Free** — restricted preview: same fixed **10 MCQs + 2 notes** for every
  free student (starting content of one subject in the first block), never
  rotating. Premium features visible but locked, not sampled. **AI zero
  use on Free** — not even once.
- **Monthly** — Rs 500/month. AI **10 questions/day + 200/month**.
- **Yearly** — Rs 1,500/year. AI **30 questions/day + 600/month**.

Highlight Ask AI and explain-after-wrong-MCQ count in the same AI limit.
Daily limit soft, monthly limit hard. Limits reset midnight Pakistan time.
**Previews that work (locked, Faizan 23 Dec 2026):** the Study Planner is
part of the **Yearly plan only**; Quiz Builder is on both paid plans. Everyone
may use their forms; the plan message appears only when Create is pressed, and
the server refuses (no plan, quiz or session is saved).
**Tutor Mode is a mode, not a menu entry:** started from Quiz Builder, a topic
or the MCQ Bank. No sidebar, top bar or quick-access entry.
Device limit: **1 laptop + 1 mobile/iPad** per account, enforced server-side.
Expiry returns account to Free automatically; progress/bookmarks/highlights
kept; premium locks until renewal. Reminders before expiry (30/7/1 day yearly).

### MCQ areas and modes (Phase 1)
Three areas: **Mock Exams tab**, **QBank** (block/module/subject/topic),
**Quiz Builder** (paid to start, see Previews; selects from existing bank only, never generates
MCQs; cross-block/module/subject/topic selection). Every area has
**Tutor mode layout (corrected and locked, Faizan 18 Dec 2026 night):**
desktop three panels — **LEFT question palette / attempts navigator**
(numbered grid of ALL questions in the session, e.g. 1–50; current
question highlighted; answered / wrong / unanswered / bookmarked states
in distinct colours; progress "12 of 50" + timer), **MIDDLE the MCQ**
(stem, options, Previous/Next; per-option explanation appears ONLY
after the student selects an option — never before),
**RIGHT side first shows only an "Open notes" button/option; the notes
panel (two tabs: Master Notes | Revision Notes) appears ONLY after
the student clicks it** (flow locked, Faizan 18 Dec 2026 night).
Opening notes before answering counts as help = assisted attempt.
Notes are NEVER on both sides — the earlier prototype layout
(lecture notes | MCQ | textbook chapter) is superseded; do not rebuild
it. Reference image: `docs/prototype-reference/tutor-mode-corrected-reference.webp`
(generated mockup with dummy data — layout reference only, its dummy
text/numbers are not content). Mobile: same flow — Question (with "Open notes" button; notes view
with Master|Revision tabs only after tapping it) / Palette (grid
reachable without losing the current question). Practice and Mock keep their exam layout with the
same palette component; no notes there.
**Practice mode** (exam-style; correct answers and
explanations at the end). Every MCQ explains **every option**, correct and
wrong. **MCQ ID (locked, Faizan 18 Dec 2026 night):** every MCQ has a
visible unique public ID (format `CME-1042`), shown small on the
question screen in every mode. It is the handle students quote in
error reports, admin searches by it to open the exact MCQ, and attempt
history/versioning keeps referring to it when the MCQ is edited. The
public ID never changes once published and is never reused after
deletion; it is separate from the internal database UUID.
Flag, bookmark, confidence rating; assisted flag recorded separately
from unassisted. Mock exams: server timer, autosave/reconnect, question
palette, no notes/hints/AI during exam, server grading, instant results.

### AI behaviour
Answers **only from CME material**, source shown on every answer, clear
refusal when the answer is not in the material, no guessing, no diagnosis
or treatment, not a general chatbot. Plan checked **before** retrieval and
before serving any cached answer. **Exact-match cache only** — never
semantic/fuzzy (hyper- vs hypo- type traps). Cache is internal, never shown
to students, and every question still counts against the limit.
**AI model decided (Faizan, 19 Dec 2026): GPT Luna via OpenAI direct**
(`AI_MODEL=gpt-6-luna`, `AI_BASE_URL=https://api.openai.com/v1`),
reasoning effort low, short answers; it must still pass `docs/AI-TEST-PACK.md`
before serving students. Cloudflare Workers AI is dropped (R2 stays).
**Answer language (Faizan, 19 Dec 2026):** reply in the student's language
and script — English → English, Roman Urdu → Roman Urdu, Urdu script →
Urdu script; medical terms stay in English. Code must swap the whole provider by changing
exactly three settings: **API key, provider base address, model name**.
Leave them empty with a clear error if unset. Never hardcode a model or
provider. Exact answer-length rule is also open until test answers are
seen; the test pack's shape (one-line answer, 2–3 sentence reason, exam
point, ~150-word normal cap, length follows the mode asked) is the
starting prompt, marked as to-confirm.

### Payments and contact
Bank account + Easypaisa. Student uploads screenshot + transaction ID;
admin verifies against the receiving account (screenshot alone is not
proof) before activation. Every activation recorded with who/when.
No WhatsApp community link, no in-app community in any phase.
**Talk to a real person**: the CME number is WhatsApp. Students get a
"Text on WhatsApp" button (wa.me link), never "Call now"; no number, no
button (locked, 24 Dec 2026). Syllabus tracker Phase 1; calendar study planner Phase 2,
entirely inside the website.

### Phase placement
Phase 1: accounts/plans/payment, device limit, MCQ bank + 3 areas + 2
modes, topic hub, notes (2 kinds), AI tutor + Highlight Ask AI (paid),
topic search, bookmarks/wrong review, basic progress, syllabus tracker,
streaks, admin panel inside same website at `/admin` (one login,
server-side role check; author/reviewer separation; SIMPLE five-section
panel per `docs/ADMIN-PANEL.md` + `docs/admin-reference/` images — Home/Content/
Check & Publish/Students/Settings, plain labels, no extra dashboards),
Talk to a real person.
Phase 2 (design-ready, do not build): flashcards, study planner, own
notes, full analytics/mastery, OSPE, gamification, emergency packs,
past papers/recalls.
**Read aloud is OUT of Phase 2.** Do not build it, do not promise it.

## Never do these

1. Never hardcode an AI model, provider, or API key. Three settings only.
2. Never build student-created flashcards or custom decks. Flashcards are
   admin-panel, team-reviewed only (Phase 2).
3. Never build read aloud, study planner, OSPE, own notes, gamification,
   emergency mode, or past papers in Phase 1.
4. Never invent medical content, MCQs, notes, explanations, learning
   objectives, prices, limits, or account details. Seed only the 1st-year
   structure. The team uploads real content through the admin panel.
5. Never send MCQ answer keys / correct options to the browser before
   submission. Grading, timers, and plan checks are server-side only.
6. Never weaken security: RLS default deny on every table; secret and
   service-role keys server-only; premium entitlement checked before AI
   retrieval, before serving cached answers, and before signing file URLs;
   locked content unreachable via search, AI, API, or direct link.
7. Never add a download feature for notes, a community, or a WhatsApp
   community link.
8. Never put real secrets in code, docs, or commits. `.env.example` holds
   names only.
9. Never bring back lecture notes, textbook notes or "CME Notes" as a kind,
   a menu entry or a label. Only Master Notes and Revision Notes.
10. Never present an open item (below) as decided, in code or copy.

## Open items — placeholder in config, report, do not invent

- Final AI model + provider — DECIDED 19 Dec 2026: GPT Luna (OpenAI);
  `docs/AI-TEST-PACK.md` PASSED on it 19 Dec 2026 (22/22 language, 4/4 refuse,
  3/3 traps, 6/6 length; prompt `v4-to-confirm`) — see FINAL-REPORT §4.
- Exact AI answer-length rule (after `docs/AI-TEST-PACK.md` results).
- Talk to a real person number (`NEXT_PUBLIC_CME_CONTACT_NUMBER`).
- Bank + Easypaisa account details shown on the payment page
  (admin-editable site settings, empty until supplied).
- Mock exam scope / question count / time per mock type (admin-configurable
  per mock, sensible defaults labelled as defaults).
- Exact free bookmark limit (config constant, labelled to-confirm).
- Who verifies payments / handles support (admin roles support both).
- Domain attach (domain already bought; attach after development).
- Vercel setup is complete and Faizan reported the Cloudflare/R2 work
  done on 18 Dec 2026 night. Bucket/API-token existence is unconfirmed:
  check at Step 4 per `docs/CONNECTIONS.md`, never create duplicates, and
  code must handle missing R2/AI env vars with clear errors.

## How to work

- Follow `docs/BUILD-ORDER.md` one step at a time. Finish a step, run its
  acceptance checks, report, and stop. Do not run ahead into later steps.
- Small, verified steps. Minimal targeted changes; preserve working
  functionality; exact file names in reports.
- Never claim a test passed unless you ran it and saw it pass. Show the
  check, not just the verdict.
- Before building a screen, check `docs/DESIGN.md` and the prototype screenshots; before a feature, check
  `docs/SYSTEM.md`; before schema/security, check `docs/ARCHITECTURE.md`.
- Record from day one (Phase 2 depends on it): every MCQ attempt (IDs and
  small numbers only — never copies of question text), daily activity,
  bookmarks, highlights, AI usage per student/feature.
- Token discipline: read the pack instead of asking; do not re-ask decided
  things; ask only when a genuine open item blocks the current step.
- Report after each step: what was built, files changed, how to run it,
  env vars Faizan must fill, checks run with results, anything unclear.
- If documentation conflicts, the later dated decision wins; this pack
  already applies that. Flag the conflict instead of silently choosing.

### Optimization (locked 18 Dec 2026 night)

Follow `docs/OPTIMIZATION.md` in every relevant step: payment screenshots
private in R2, purged after retention while the payment record stays;
storage hygiene (note purge, replaced images deleted); upload
compression, prepared/lazy note pages, dashboard caching; AI exact-match
cache, published-only sources, short default answers, clear limit
message; lean attempt rows (IDs + answers only) and log pruning so
1,000–1,200 users hold; bulk MCQ import, 
one-click payment verify; delete = hide then purge, author ≠ reviewer
(authors and reviewers never publish their own work; **a superadmin may
check and publish their own**, Faizan 24 Dec 2026, migration 0024),
daily backup (location decided after the build — see deferred
services above), connection status on Admin Home.

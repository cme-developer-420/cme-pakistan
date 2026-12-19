# CME Pakistan — Approved Prototype Design (V4)

Faizan's decision, 18 Dec 2026: skip further team review of the prototype
and build the real Phase 1 end to end, keeping this design. This file and
`prototype-reference/` screenshots are the **primary visual reference**.
The team wireframes are secondary background only; where anything
conflicts, this design plus the locked decisions in `SYSTEM.md` win.

## What V4 proved (verified 18 Dec 2026)

- Premium navy design, desktop sidebar + mobile bottom navbar.
- Phase 1 only — no flashcards, planner, OSPE or emergency-mode screens
  or plan copy.
- Dashboard: greeting with student name, continue/streak/syllabus-tracker
  cards (Block A 39%, B 47%, C 42% dummy values). **No weekly-goal card**
  (Phase 2 planner territory).
- One text wordmark everywhere: stethoscope tile + "CME Pakistan" in
  sidebar, mobile header, Login and favicon. Final logo still undecided;
  keep the wordmark swappable in one component.
- Floating doctor robot: greeting bubble auto-hides, content keeps clear
  space so the robot never covers cards; **locked on Free** (tap goes to
  Plans, zero AI use); **hidden in Practice/Mock** exam screens.
- Plans: Free Rs 0 / Monthly Rs 500 / Yearly Rs 1,500; AI limits
  10/day + 200/month (Monthly) and 30/day + 600/month (Yearly), counter
  shown in AI chat header; payment steps bank/Easypaisa → screenshot +
  transaction ID → admin activation; device limit 1 laptop + 1 mobile.
- Mock Exams: focus layout, timer, "Leave this exam?" confirmation.
- Tutor mode **layout corrected after V4 (Faizan, 18 Dec 2026 night)**:
  LEFT question palette/attempts navigator (numbered grid, current
  highlighted, answered/wrong/bookmarked states, progress + timer),
  MIDDLE MCQ (explanation only after an option is selected), RIGHT
  side first an "Open notes" button — notes panel with Lecture notes |
  Textbook notes tabs appears only after clicking it (the corrected
  reference image shows the notes-open state). The V4 Tutor screenshots in this pack
  (`desktop/29-tutor-answered.png`, `mobile/31-tutor-notes-tab.png`)
  show the OLD notes-on-both-sides layout — superseded, do not copy.
  Corrected reference: `tutor-mode-corrected-reference.webp` in this
  folder (dummy-data mockup, layout only).
- Every MCQ shows a small unique public MCQ ID (`CME-1042`) for student
  error reports and admin search; never changes, never reused.
- Six subjects in every module including Minors; varied dummy progress.

## Do not copy from the prototype

- Dummy data, dummy student ("Ayesha Khan"), dummy percentages.
- Generic MCQ placeholder stems/options ("Option A: first answer
  choice") — real MCQs come from the admin panel; never invent medical
  teaching content.
- Any client-side plan/lock logic. In the real build every lock, limit,
  timer and grade is enforced on the server (see `ARCHITECTURE.md`).
- The prototype folder/code itself: it is a Vite dummy-data reference.
  The real build is a fresh Next.js app in its own folder; port the
  look and layout, not the code structure.

## Screenshots in this pack

Desktop: login, dashboard (paid + Free), topic hub, Quiz Builder,
analytics, plans, tutor answered (OLD layout — see correction above),
mock running, AI chat, robot locked on Free, plus
`tutor-mode-corrected-reference.webp` for the locked Tutor layout.
Mobile: dashboard (paid + Free), tutor notes tab (old layout), mock
exit confirm, yearly AI chat counter. Match spacing, hierarchy and
tone; exact dummy numbers are not design.

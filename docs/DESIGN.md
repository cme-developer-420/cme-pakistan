# CME Pakistan — Design Direction

The approved V4 prototype is the **primary visual reference** for the
real build (Faizan, 18 Dec 2026: design stays, build proper Phase 1).
Read `PROTOTYPE-REFERENCE.md` and look at `prototype-reference/`
screenshots before building any screen: navy sidebar, light content,
card style, dashboard, Notes, Quiz Builder, Mock Tests,
Analytics, Plans, floating doctor robot. Match that look and layout.
The team wireframes are secondary background only. Where anything
conflicts with the locked decisions in this pack, **the locked
decisions win**. Corrections that override the wireframes:

- **No "Create Custom Deck" / "My Decks"** — flashcards are
  admin/team-reviewed only; students never create flashcards.
- **Minors present** — six subjects in every module (the wireframe
  Foundation screen shows only five).
- **Free-lock states everywhere** — premium visible but locked; AI
  chatbot zero use on Free (wireframes show no locks).
- **Study planner is Phase 2 only** — do not build the wireframe
  calendar planner in Phase 1.
- **Lighter dashboard** — the wireframe dashboard is overloaded; keep
  today / continue / progress headline only, detail goes to Analytics.
- **Mobile bottom navbar + floating AI doctor robot** — wireframes are
  desktop-only; mobile uses bottom navbar, and the AI tutor is a small
  floating doctor robot (locked on Free, hidden in Practice/Mock).
- **Tutor mode layout corrected (Faizan, 18 Dec 2026 night)** — LEFT
  question palette/attempts navigator (numbered grid of all session
  questions, current highlighted, answered/wrong/unanswered/bookmarked
  states, progress + timer), MIDDLE MCQ + options (explanation appears
  ONLY after the student selects an option), RIGHT side first shows
  only an **"Open notes" button** — the notes panel with
  **Master Notes | Revision Notes** tabs appears ONLY after clicking
  it (flow locked, Faizan 18 Dec 2026 night).
  Notes on both sides (the V4 prototype Tutor screenshots) is
  superseded — do not copy that layout. Reference:
  `prototype-reference/tutor-mode-corrected-reference.webp`.
- **MCQ ID on every question** — small unique public ID (`CME-1042`)
  visible on the MCQ in every mode; used for student error reports and
  admin search. Never changes, never reused.
- **Readable text sizes** — wireframe Analytics text is too small.
- **No big AI anatomy images on cards** — icon + colour instead; real
  diagrams come with real content.
- Screens missing from the wireframes (auth, pricing/payment, admin
  panel, AI tutor chat, search, bookmarks, settings, empty/error
  states) are specified in this pack — build them in the same visual
  style as the wireframes.


## 1. Theme and layout

- **Navy blue theme** (approved): navy sidebar, light content area.
  Premium and medical feel. Define colour/spacing/type tokens once
  (CSS variables / Tailwind theme) and reuse; no per-screen one-offs.
- Sidebar layout on desktop; bottom nav or compact top bar + drawer on
  mobile. Most students are on phones — **mobile-first**, then desktop.
- Readable text sizes everywhere (wireframe Analytics/Planner text was too
  small). Minimum body text ~15–16px; tap targets ≥44px.
- Few, clean, correct diagrams only. **No large decorative AI anatomy
  images on every card** — they slow pages on student phones/slow internet
  and can be medically wrong. Icon + colour is enough for navigation cards.
- Logo (supplied by the team, 19 Dec 2026): open book with "CME". Files in
  `public/brand/` — `logo.png` for light backgrounds, `logo-white.png` for
  the navy sidebars, `logo-navy.png` (white pages kept) for the sign-in
  screen; favicon `app/icon.png`, `app/apple-icon.png`. Shown only
  through `components/Wordmark.tsx`.
- Fast on slow internet: lazy-load images/PDF pages, cache static assets,
  avoid heavy client bundles on student screens.

## 2. Phase 1 navigation

Sidebar (desktop) / nav (mobile):
Dashboard, MCQ Bank (QBank), Mock Exams, Quiz Builder, Notes, Analytics
(tracker + basic progress), AI Tutor. Plus: Search, Bookmarks, Plans,
Talk to a real person, Settings/Profile.
Phase 2 adds Flashcards, Planner, OSPE as they launch — do not show
Phase 2 items as usable in Phase 1; if shown, visible-but-locked with a
"coming in Phase 2" state only where Faizan approves. Default: hide
unbuilt Phase 2 features from Phase 1 navigation.

## 3. Screens to build (Phase 1)

Student:
1. Landing / plans entry (Free preview, Monthly Rs 500, Yearly Rs 1,500).
2. Auth: **direct signup** asking exactly **Name, email, WhatsApp
   number, college, university, year** (plus password), login, forgot
   password, onboarding/plan selection. No email-verification gate in
   the build — email-sending service is deferred until after the build.
3. Dashboard — **light**: today/what to study, progress summary, continue
   where left off, streak, tracker headline %. Detailed numbers live in
   Analytics, not here. (Wireframe dashboard was overloaded — do not copy.)
4. Curriculum browse: Block → Module → Subject → Topic, all six subjects
   incl. **Minors** in every module.
5. Topic hub: Master Notes, Revision Notes, MCQs, counts, completion,
   coming-soon states.
6. QBank flow: hierarchy → topic → Tutor/Practice choice.
7. Tutor mode: desktop 3 panels (LEFT question palette/attempts grid
   with progress + timer | MIDDLE MCQ + options, explanation only
   after an option is selected | RIGHT "Open notes" button first,
   notes panel with Master Notes / Revision Notes tabs only after
   clicking it); mobile same flow (Question with "Open notes" button /
   Notes / Palette). MCQ ID (`CME-1042`) shown small on every
   question. See `tutor-mode-corrected-reference.webp` (shows the
   notes-open state).
8. Practice mode: question flow, palette, submit, results + review with
   per-option explanations.
9. Mock Exams: list, instructions, exam screen (server timer, palette,
   autosave indicator), results + review.
10. Quiz Builder: content tree with cross-module multi-select, count,
    mode, pool (new/wrong/bookmarked/mix), then Tutor/Practice flow.
11. Notes: Master Notes and Revision Notes by hierarchy; notes
    reader (in-site PDF viewer only, **no download**; text/document PDFs, highlight + Ask AI on selected
    text, saved highlights).
12. AI Tutor chat: messages, source citations, limit counter
    (today/month remaining), refusal state, locked state for Free.
13. Search: input + results (locked = titles/counts only).
14. Bookmarks & wrong-review lists.
15. Analytics: syllabus tracker total/block/module/subject/topic %,
    basic progress, weak topic names, streak.
16. Plans & payment: plan comparison, bank/Easypaisa details (from site
    settings; empty state if not supplied), screenshot + transaction ID
    upload, **pending verification** state, rejected state with retry.
17. Talk to a real person: CME number from settings; if unset, show a
    neutral "number coming soon" state — never a fake number.
18. Settings/Profile: account, plan/expiry, devices (1 laptop + 1 mobile),
    sign out other device.
19. Empty states (no content yet, no bookmarks, no results) and error
    states for every list/screen. Coming-soon ≠ available.

Admin (same website at `/admin`, one login, distinct layout, server-side
role check + MFA; students refused even if they type `/admin`) — SIMPLE,
five sections only (full spec `ADMIN-PANEL.md`, approved by Fizzy
18 Dec 2026 night; visual reference `admin-reference/01-home.webp`,
`02-content.webp`, `03-check-and-publish.webp`, `04-students.webp`;
Settings in same clean style, no reference image):
20. Home: what needs attention (payments, reviews, reports, failed
    processing, orphans) + connection status (database/R2/AI) —
    no decorative charts.
21. Content: structure/topics/learning objectives, MCQs (+ID search,
    bulk import), Master and Revision Notes (one PDF, one topic), mock exams, free-preview picker, Removed list.
22. Check & Publish: review queue, authors and reviewers cannot publish own work, a superadmin can.
23. Students: payments to verify, student plan/expiry/usage, signup
    details (WhatsApp/college/university/year), device
    reset, manual plan grant/extend, suspend, reports by MCQ ID.
24. Settings: Talk number, bank/Easypaisa, team roles, activity log,
    connection status (database/R2/AI).
Plain labels only (Draft / Waiting for checking / Published / Hidden /
Removed); phone-usable for payments and publishing.

## 4. Free-plan lock states (every premium surface)

- Premium features visible but locked: lock icon + plan label; tap opens
  plans page. Applies to Mock Exams, Quiz Builder, full QBank, full notes,
  AI Tutor, Highlight Ask AI, full analytics.
- AI Tutor on Free: fully locked, zero use — no sample question.
- Locked content: titles/counts only. No locked text in search results,
  AI answers, page source, or API responses.
- Free preview (fixed 10 MCQs + 2 notes) clearly labelled as preview.

## 5. Wireframe corrections (locked)

1. No "Create Custom Deck" / "My Decks" — flashcards are team-reviewed
   only (Phase 2). No student deck creation anywhere.
2. Minors present — six subjects in every module.
3. Free locks designed on every premium screen (absent in wireframes).
4. Study planner is Phase 2 — no calendar planner in Phase 1 screens.
5. Dashboard light (today / progress / continue); detail to Analytics.
6. Mobile screens for everything, especially Dashboard, MCQ/Tutor (tabs),
   notes reader (wireframes were desktop-only).
7. Missing screens added: auth/onboarding, pricing/payment + pending,
   AI tutor chat + limit counter, search, bookmarks, Talk to a real
   person, settings, empty/error states, entire admin panel.
8. One variant per screen; readable text; few clean diagrams, no big AI
   anatomy card images; sidebar trimmed to Phase 1 items above.

## 6. Interaction rules

- Tutor palette states must be colour + label distinct (answered,
  wrong, current, bookmarked, unanswered); tapping a number jumps to
  that question without losing answers.
- MCQ answering: in Tutor the explanation appears only after the
  student selects an option. Then (24 Dec 2026, `components/McqOptions.tsx`)
  the right option turns green, a wrong pick red, the explanation opens under
  each option one after the other, the right one with its diagram, and the key
  point stands below in its own card. Each can be closed and opened. No shake;
  still with reduced motion. Practice and Mock reviews and the admin preview
  use the same component. Notes: they stay hidden behind the
  "Open notes" button until clicked (opening them before answering =
  assisted attempt); none until end in Practice/Mock. Flag/bookmark/confidence controls reachable one-handed
  on mobile.
- Mock exam: timer always visible; palette answered/unanswered/flagged;
  autosave indicator; leave/refresh warning; no AI/notes entry points.
- AI answers: source shown under every answer; limit counter updates;
  refusal state distinct from error state.
- Payment: pending state persistent until admin decision; no fake success.
- Accessibility basics: focus states, labels, contrast on navy/light,
  keyboard navigation for MCQ options.

## Design system update (Faizan, 22 Dec 2026; its colours, serif headings and line drawings are replaced by the 23 Dec section at the end)

- Look: a premium medical textbook meets a study dashboard. Navy for authority and headings, cream page
  for reading, white cards. Serif (Source Serif 4) for headings, chapter titles, prices and figures; Inter
  for interface text.
- One action colour: gold with navy text (`--action`). Green only for correct and completed. Amber and red
  only for review and wrong. No bright royal blue, no cyan or purple.
- Module and subject artwork are the line drawings in `components/Plate.tsx`, always with a caption in banners.
- The floating robot is now the AI mark (`components/AiMark.tsx`), a speech mark with a pulse line. On Free it
  opens `/ai-tutor`, which shows an example and links to Plans.
- No student screen says "being prepared" or "coming soon". Without content it shows the real structure or an
  example marked as an example. Example medicine comes only from `docs/AI-TEST-PACK.md`.
- Free preview size and AI limits are never shown to students as numbers.

### Structure follows the wireframes (23 Dec 2026)
- `docs/wireframe-map.md` decides what is on each student screen and where. Student styles live in `app/student.css` (after `globals.css`).
- Navy buttons open things (`.btn-navy`); gold (`.btn`) only for the one next step. One AI panel, no AI page. Motion only for panels and menus; cards fade in with CSS; "reduce motion" is respected.

## Wireframe visual system (Faizan, 23 Dec 2026; the later decision wins)

- Look: bright blue, teal and white with a navy sidebar, as the wireframes. No cream, beige or gold, no serif headings (Inter only), no line-art plates.
  Tokens are at the top of `app/globals.css` and `app/student.css`.
- Blue (`.btn`) for the next step, green for progress (`.btn-navy` is gone, see the last section). Zero is a value and is shown.
- **The wireframes decide content and placement. Pictures only fill the picture slots that are drawn there** (Faizan, 23 Dec 2026).
- Pictures come only through `components/Pic.tsx`. `TERM`: one picture per block, module and subject, never lent to another name.
  A slot is never larger than its picture file (`scripts/shots.mjs` reports ENLARGED). `FEATURE`: one picture per hero or card slot. The box is always landscape, cover, never stretched; `scripts/shots.mjs` checks this on every screen it photographs.
- One AI chatbot, opened only by the floating doctor (`components/TutorPanel.tsx`), Highlight Ask AI and Explain my mistake. The doctor has a strip of
  its own beside the page (desktop) or at the end of the bottom bar (phone), so it covers nothing. Hidden in Practice and Mock. No avatar file was supplied: `components/AiMark.tsx` is a line icon.
- Words next to a value are one string (`{`Open ${title}`}`), so no space is lost in the text layer.

## 24 Dec 2026: the look (wins over older style notes above)
Placement and content still come from the wireframes. Only the visual layer changed; all of it is in `app/feel.css`, loaded last.
- Character: exact, lit, tactile. Navy is the frame, white the paper, blue the action. Student and admin share the same frame.
- Type: Red Hat Display for headings and figures, Inter for everything else.
- Depth: soft layered shadows, light from the top left. Links that are cards rise a little and carry a light that follows the mouse. Pictures are never scaled.
- Buttons are soft keys: hover lifts, press sinks, focus shows a ring, waiting shows its own words in the same width, disabled is flat.
- One heartbeat crosses the landing page only (the lines in banners were removed on 24 Dec, see below).
- Motion: content arrives in a short stagger, bars and rings fill, the blue menu marker slides to the page chosen. "Reduce motion" turns it off. `motion` stays the only animation library.
- The locked AI panel no longer shows an example conversation: no sample content anywhere.

## 24 Dec 2026, later: one place, said once (Faizan's design flaw list; wins over older notes)
- **A page never repeats its own level.** A child page has a breadcrumb of its parents (`Crumbs`, first link says "Dashboard") and one heading. Brothers and sisters are chosen on the parent page only. A block has no page of its own: Curriculum shows the blocks once and the inside of the chosen one under them.
- **One heading per thing.** No heading text is on a screen twice; `live-design.mjs` checks it.
- **Opening of a page:** a section of the menu uses `PageHead` (icon, name, one sentence). A place in the curriculum uses `Banner`, a slim strip with its picture, one line of facts and progress. The dashboard picture is used on the dashboard only. No drawn lines.
- **Tabs:** `components/Tabs.tsx` is the only tab row. One line, never wrapped, slides sideways on a phone, white marker that moves to the chosen tab.
- **Cards you choose from:** `PicCard` (picture, tags, progress, button) and `DoorCard` (text left, picture right, arrow). Rows line up through subgrid. Subjects come in curriculum order everywhere.
- **Buttons:** `.btn` is the one next step, `.btn-ghost` everything else, `.link-btn` / `.link` quiet text. Red only for Finish and Delete.
- **Long forms** (Planner, Quiz Builder) end in `.do-bar`: the choice in one line with its button, stuck to the bottom of the window.
- **A number is only shown when it means something** (24 Dec 2026): no answers yet is "Not yet", not 0% accuracy; a block without topics says "No topics yet", not 0%; finished counts leave out empty blocks, modules and subjects. Quiz Builder never offers more MCQs than the choice holds, and a part without MCQs says "No MCQs yet" and cannot be ticked.
- **The state of a topic** (In progress, Done) stands under its title: it is about notes and MCQs together. **Footer:** Plans only; Settings and Help & Support are in the menu. On a computer the doctor button stands above the footer.
- **Going to another page:** the menu and the tab mark the choice at the press. The open page stays until the next one is there; only after 0.65 s its outline appears (`components/Waiting.tsx`). There are no `loading.tsx` files. A link that only reads is fetched while the pointer rests on it (`components/NavPulse.tsx`).
- **Motion:** content glides 10 to 12 px into place and stays readable, cards follow each other 38 ms apart, figures count up (`components/Num.tsx`), bars and rings fill, the light in the strips and behind the page drifts slowly. All of it is off with "reduce motion".

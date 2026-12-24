# Wireframe map: the contract for the rebuild (22 Dec 2026)

Source: `docs/wireframes/design_wireframes.pdf`, 21 pages, 38 drawings. Every page was rendered and read as an image.
"a" is the upper drawing on a page, "b" the lower one. The final report checks the built screens against this file.

**Status words.** *Real*: works on real data. *Placement*: the drawn screen with an honest empty state, no invented
behaviour. *Not built*: a locked decision forbids it.

## 0. Rules used to settle differences

| # | The wireframe draws | What is built, and why |
|---|---|---|
| L1 | "Pro, Rs 4,999/year", one paid plan | Free, Monthly Rs 500, Yearly Rs 1,500 (locked) |
| L2 | AI Tutor as its own page and menu item | One panel, opened by the floating doctor only. No page, no menu item, no quick-access tile (23 Dec 2026) |
| L3 | Notes beside the MCQ from the start | Right side shows only "Open notes" until clicked (locked) |
| L4 | "Show the answer" button in Tutor mode | Not built: explanations appear only after an option is chosen (locked) |
| L5 | Tutor mode for mocks and a mock with notes | Mock: no notes, no help, answers only at the end (locked) |
| L6 | "Download PDF", "Downloads" | Not built (locked) |
| L7 | "Create Deck", "My Decks", "Custom Decks" | Not built: cards are written and checked by the team (locked) |
| L8 | KMU, KEMU, KMC, PMC, real textbook names | Not shown. The student's own college and university (from sign-up) are shown where a chip is drawn |
| L9 | Subtopic level under Topic | Hierarchy ends at Topic (locked). Subtopic screens show the topics of a subject |
| L10 | Five subjects | Six, with Minors (locked) |
| L11 | "Block II", Block B = CVS etc. | Block A Foundation + Blood, B MSK, C CVS + Respiratory (locked) |
| L12 | "CME Notes / Textbook" tabs | "Master Notes / Revision Notes" (locked names, 23 Dec 2026) |
| L13 | Emoji (waving hand, flame) | Line icons (locked) |
| L14 | Purple admin portal with 9 sections | Five sections, navy (`docs/ADMIN-PANEL.md`, locked) |
| L15 | 4-step onboarding | One sign-up form with the locked fields |
| L16 | Dummy numbers, photos, names, "Trusted by" | Real numbers only. Nothing earned yet shows as empty, not as a sample |
| L17 | 3D anatomy photographs | The supplied pictures fill the drawn picture areas, in the drawn position (23 Dec 2026). They never add a slot or move content |
| L18 | "Courses", "video lectures", "Clinical Skills" | Not a CME feature in any phase. Left out |
| L19 | Two or three versions of one screen | The later, more detailed drawing wins; the other is listed as superseded |

**Shared frame (all app screens).** Navy sidebar on the left, navy bar on top, light panel with a rounded top-left corner.
Top bar: search box with shortcut hint, "Quick actions" menu, bell, avatar with name and menu. Under it a breadcrumb, then the page banner.

**Sidebar.** The drawings use five different lists. The list built is the one from the most detailed screens (p1b, p2b to p6a, p18 to p21),
plus the items only the Notes and Quiz Builder pages draw:
Dashboard, Curriculum, MCQ Bank, Quiz Builder, Notes, Flashcards, Mock Exams, OSPE / Viva;
line; Saved Work, Analytics, Planner, Settings, Help & Support.
"Mistake Book" and "Bookmarks" are inside Saved Work, as p1a panel 12 draws them. Plans is in the avatar menu ("Subscription & Payment", same panel) and in the Free card.
**Phone.** No phone drawing exists. Locked rule: bottom bar with the doctor at its right end; drawn sections stack in reading order.

---

## Page 1

**p1a. Overview, dark: 12 small screens** (p2a is the light version of the same 12)

| Panel | Sections in order and place | Route | Conflicts and gaps | Status |
|---|---|---|---|---|
| 1 Public landing | Top: logo, links Features / Curriculum / Pricing / About / Support, Log in, Get Started. Left: pill "For MBBS students in Pakistan", headline, text, two buttons, trust line. Right: picture. Bottom: strip of 6 features | `/welcome` (signed-out `/`) | "Trusted by" is not a fact (L16). "Free trial" becomes "Start free". No About text exists, so no About link. Help needs a login | Real |
| 2 Pricing and onboarding | Left: Pricing, plan cards. Right: "Set up your learning space" | Pricing: `/welcome#pricing` and `/plans`. Set-up: `/signup` | L1, L15. Monthly/Annual switch not needed: both paid plans are shown | Real |
| 3 Student dashboard, small | Superseded by p1b | `/` | L19 | |
| 4 Curriculum Explorer | Tabs By block / By subject. Left: block cards with progress. Right: chosen block with tabs Overview / Learning objectives / Resources, "This block includes", progress, button | `/browse` | Pre-clinical / Para-clinical / Clinical tabs: only 1st year exists | Real |
| 5 Tutor workspace, small | Superseded by p2b and p21 | `/session/[id]` | "64% answered correctly" by others: not specified | |
| 6 Notes library and books | Superseded by p11 to p14. "Books" column | `/notes` | L8, L12. Mind maps and diagrams: no such content kind | |
| 7 Mock exams / past papers | Superseded by p16 and p17 | `/mocks` | L8 | |
| 8 AI Tutor | Chat page with history | the one panel | L2. Its history is in the panel | Real, as panel |
| 9 Flashcards decks | Superseded by p9 to p11 | `/flashcards` | L7 | |
| 10 Study planner + emergency revision | Emergency card: 24 hours / 48 hours / 7 days | `/planner` | Pack content, weights and minutes per topic are not specified | Emergency: Placement |
| 11 OSPE / OSCE + analytics | Tabs OSPE practice / Viva QBank / OSCE cases / Spotters / My performance. Subject filter. Station card. Right: performance donut, subject bars | `/ospe` | Station format, rubric, marking and images are "settled in Phase 2" (SYSTEM §6, §7) | Placement |
| 12 Workspace and account, admin portal | Tiles Bookmarks, Mistake Book, My Notes, Highlights. Account settings, Subscription & payment, Help. Admin portal | `/bookmarks`, `/settings`, `/plans`, `/contact`, `/admin` | L14. Admin is not redrawn here | Real |

**p1b. Dashboard** (same drawing again on p5b and p6b): `/`

1. Banner, full width: welcome line, one sentence, three chips (year, university, current block), picture right
2. Row of 6 cards: Today's questions, Accuracy, Study streak, Due reviews, Coverage progress, Upcoming exam
3. Row 2, four columns: Resume learning | Recommended weak topics | Current block progress | Bookmarks, then Reminders, then Upcoming deadlines stacked at the right, running down beside row 3
4. Row 3: Today's study plan | Recent activity | Exam readiness / performance snapshot (14-day line, three tiles)
5. Bottom, full width: Quick access, 7 tiles

Gaps: a daily question target ("72/100"), exam date, exam readiness formula and rank have **no spec**. Those places are kept: today's count is shown without a target,
"Upcoming exam", "Exam readiness" and "CME rank" say plainly that there is nothing to show. Reminders and deadlines list only true facts
(open mock, payment being checked, cards due, plan end date, study plan end date). Recommended weak topics follow the locked rule (5 questions, under 60%) and are paid.

## Page 2
**p2a** light version of p1a. **p2b Tutor Mode**: `/session/[id]` (tutor)
1. Breadcrumb. 2. Banner with chips. 3. Three columns. Left: "MCQ Navigator", set name, progress, legend with counts, 5-wide grid with state marks, bar at the foot (flag, "Question 12 of 20", back, next).
Middle: Q number, place, bookmark, flag, more; stem; options; the chosen option opens with its explanation; correct answer bar; explanation.
Right: Master Notes | Revision Notes tabs.
Conflicts: L3, L4, L12. Kept: public MCQ ID on the question (locked), all options explained after answering (locked).
Separate "High-yield reasoning" text and diagram: no such field in the MCQ record. The explanation is the per-option text.

## Page 3
**p3a Practice Mode**: `/session/[id]` (practice), and `/mock/[id]` with the same layout
Breadcrumb; banner; strip (mode, "Question 12 of 40", time, Finish session in red at the right); left navigator grid with the legend under it; right question card with A to E; foot bar: Previous at the left, Submit answer, Next at the right. No Skip button (24 Dec 2026): Next without an answer counts as skipped. The site menu is hidden during an attempt; leaving asks first.
Gap: Practice has no time limit in the spec, so it shows time used; Mock shows time remaining from the server.
**p3b Subtopics + Choose practice mode**: `/qbank?subject=…&topic=…`
Breadcrumb; banner with chips; left card: radio list with icon, name, MCQ count; right card: two mode cards (Practice, Tutor), then "Start practice". L9: the list holds topics.

## Page 4
**p4a Subject topics**: `/qbank?subject=…`. Banner; left rows (picture, name, counts, bar, percent, arrow), the current one outlined; right "Subject progress" (donut, three counts, totals, streak). L9.
**p4b Module subjects**: `/qbank?module=…`. Banner with chips; picture cards 3 then 2 (six subjects make 3 + 3), one marked "Recommended next"; chips topics / MCQs / progress; bar; Open subject. L10.

## Page 5
**p5a Block modules**: `/qbank?block=…`. Banner; block progress strip (icon, title, donut, modules, subjects, MCQs); two picture cards with text, chips, bar, Open module.
**p5b** Dashboard again.

## Page 6: "ANALYTICS"
**p6a MCQ Bank home**: `/qbank`. Banner with 4 chips; three block cards (picture, text, chips, bar, Open block). **p6b** Dashboard again.

## Page 7
**p7a Analytics**: `/analytics`. Title with icon; tabs Syllabus coverage / MCQ performance / Mock test analysis / Study time. Left: donut "Covered" with counts and a message; Block coverage (3 cards, "View detailed breakdown"); Detailed coverage table with Show: All / Modules / Subjects / Topics. Right: Recent activity; Weekly study trend; Key insights.
Gaps: "estimated completion" and readiness have no formula, so they are left out. The other insights are counted from the student's own answers.
**p7b Syllabus coverage**: `/analytics?view=coverage`. 5 count cards (no subtopics); Syllabus tree with Expand all / Collapse all, columns, completion marks; right: Coverage overview donut, Block-wise progress, Details of the block, Completion insight.
Status: Real. Full analytics is paid, Free keeps the tracker and basic figures (locked).

## Page 8: "STUDY PLANNER"
**p8a Create plan**: `/planner/new`. Steps 1 Plan details, 2 Review plan, 3 Your study plan. Left: four columns Block / Module / Subject / Topics with Select all; duration in days; daily plan type; unavailable dates; plan summary. Right: "Your study plan" card, Calendar overview, Create button.
**p8b Your study plan**: `/planner`. Edit plan, Regenerate; 5 cards Goal, Duration, Coverage, Study days, Daily target; Calendar view / List view, month, Today; month grid; right: Plan progress, Today's plan with Start studying, Upcoming, Quick actions (Add task, Move task, Skip day).
Specified (SYSTEM §6, TEAM §9.2): scope, finish date, editable days, weak topics first, missed days moved, plain logic, inside the site, paid.
**Not specified, so not built:** exam weights, minutes per topic (therefore minutes per day and "does not fit"), size of the buffer, number and place of mock days, Revision and Weak-area days, "Add task" for things that are not topics.
Status: Real for the specified part.

## Page 9: "FLASHCARDS"
**p9a Topic page of cards**: `/flashcards?subject=…`. Banner; tabs Topic sets / All cards / Quick review; rows (icon, name, count, bar, Study or Review). L9.
**p9b Block**: `/flashcards?block=…`. Light banner; breadcrumb; two picture module cards.

## Page 10
**p10a Flashcards home**: `/flashcards`. Title; Your progress card at the right; tabs By block, Spaced repetition, Marked cards, Recently studied; three block picture cards; strip of 4 features. L7: no My Decks.
**p10b** second version of the home. From it: Continue studying card. Superseded otherwise (L19, L7).
**p11b Study a card**: `/flashcards/study`. Topic strip (total, due today, studied); large card, "Card 1 of 20", Show answer; a click, a tap or Space turns the card over in 3D (24 Dec 2026), question on the front, answer and source on the back; Exit; Again / Hard / Good / Easy with the next time under each, once the card has turned; Study settings. "Review all" beside Study on each topic: `/flashcards/review`, all cards in order, no grading, nothing saved (24 Dec 2026).
Specified: team-made and checked cards only, four card kinds, link to the source, editing a note flags its cards, FSRS scheduling, four ratings, daily new-card limit, no export, paid.
**Not specified:** the size of the daily new-card limit. It is an admin setting, empty until the team decides. "Study settings" has no spec, not built.
Status: Real (needs migration 0020). Admin side: cards are written or AI-drafted in Content and checked in Check & Publish.

## Page 11: "NOTES"
**p11a Notes, subjects of a module**: `/notes?kind=…&module=…`. Title with three kind buttons at the right; breadcrumb; navy band (icon, module, "Block A, Revision notes"); Select a subject: 6 cards (icon, name, picture, arrow).

## Page 12
**p12a Notes home**: `/notes`. Title; navy banner with picture and 3 points; two cards Master Notes / Revision Notes. "Expert reviewed" is kept as "Checked by our team" (true for everything published; a superadmin may check their own work since 24 Dec 2026).
**p12b Notes, a block**: `/notes?kind=…&block=…`. Title; Block A/B/C tabs; breadcrumb; navy band with progress and counts; Select a module: cards with icon, counts, progress, arrow.

## Page 13
**p13a** same step as p11a, second version (superseded, L6). **p13b Notes, select a block**: `/notes?kind=…`. Wide light banner; three block cards with icon and arrow.

## Page 14
**p14a Notes reader**: `/read/note/[id]`, `/read/chapter/[id]`. Breadcrumb; topic title with bookmark; previous / next / full screen; tabs of the topic; Ask AI and Bookmark at the right; three columns: Contents | page | Notes & highlights (My notes, Highlights, Add a new note). Selecting text: Highlight, Add note, Ask AI, copy.
Conflicts: L6, L12. High-yield and Mind map tabs: no such content kind. Tabs are Master Notes / Revision Notes / MCQs.
Own notes specified: attached to a topic, private, kept after expiry, paid. Status: Real (needs migration 0020; the highlights table already exists).
**p14b Notes, topics of a subject**: `/notes?kind=…&subject=…`. Light banner; breadcrumb; band with counts; Select a topic: search, order, grid / list; picture cards. "All systems" filter: no such field.

## Page 15: "QUIZ BUILDER", "MOCK TESTS"
**p15a Quiz Builder**: `/quiz-builder`. Title with Saved templates and My quizzes at the right. Left: Select content tree (block, module, subject, topic) with counts and Clear all. Right: number (10, 20, 30, 50, 100, custom; never more than the choice holds), difficulty, mode, options, Create quiz.
Gap: difficulty is an optional field on MCQs, so only levels that exist are offered. "Clinical scenario" is not recorded on MCQs: left out. The existing choice "which questions" (new, wrong, bookmarked) is kept: it works today.

## Page 16
**p16a / p16b Mock tests, two versions**: `/mocks`, `/mocks?block=…`, `/mocks?block=…&view=papers`. Home: banner, three blocks, strip. Block: two cards Past papers and CME mock tests. Past papers: title, search, chips, list. Then mode choice and a tutor view.
Conflicts: L5, L8. Past papers: **Placement**. Not specified: papers, keys, corrected keys, permission.

## Page 17: "Mcq bank" (drawings are Mock tests)
**p17a Block's mock tests**: `/mocks?block=…`. Banner; three block tabs; rows (icon, name, text, time, MCQs, level, Start). Level: not recorded on mocks, left out.
**p17b Mock tests home**: `/mocks`. Navy banner; Select a block, three picture cards; strip of 4 points.
The top menu with Courses and Books is dropped (L18). Because p16 puts two cards on the block page and p17a puts the list there, the block page has the tabs, then the two cards as a switch, then the list.

## Pages 18 to 21: "MCQ Bank", "Tutor mode"
**p18a** = MCQ Bank home (as p6a). **p18b** = Subject topics (as p4a). **p19a** = Module subjects (as p4b). **p19b** = Block modules (as p5a). **p20a** = Practice mode (as p3a). **p20b** = topics + mode (as p3b). **p21a** = Tutor mode (as p2b).
These are the cleanest versions, so spacing and order are taken from them.

---

## Screens the wireframes do not draw
Kept, in the same frame and style: topic page `/topic/[id]`, search results, results after a session or mock, buy page `/plans/pay`, contact, settings details, login, sign-up, password reset, error and 404 pages, the whole admin panel.

## Phase 2: what is missing before it can be finished

| Part | Built now | Needed from the team |
|---|---|---|
| Flashcards | Real | Daily new-card limit; first topics; who checks cards |
| Own notes, highlights | Real | Nothing |
| Study planner | Real for the specified part | Exam weights, minutes per topic, buffer size, mock days |
| Full analytics | Real | Readiness formula; estimated completion rule |
| OSPE / Viva | Placement | Station format, rubric, marking, images |
| Gamification | Placement (rank tile) | Points, badges, ranking rules |
| Emergency revision | Placement (card) | Topic weights, minutes, what is left out, summary per topic |
| Past papers | Placement | Papers, permission, original and corrected keys |

## Result: map checked against the built screens (23 Dec 2026)

Pictures: `docs/wireframe-rebuild/after` (desktop and phone). Before: `docs/design-premium/after`.

| Page | Screen (picture) | Sections and places | Differs from the drawing |
|---|---|---|---|
| 1a, 2a | `welcome`, `plans`, `browse`, `bookmarks` | As drawn | L1, L2, L14, L15, L16; no Curriculum / About / Support links |
| 1b, 5b, 6b | `paid-home` | As drawn, all 5 rows | Question target, exam date, readiness and rank say there is nothing to show |
| 2b, 21 | `tutor`, `tutor-answered`, `tutor-notes` | As drawn | L3, L4; no separate reasoning text or diagram |
| 3a, 20a | `practice`, `mock` | As drawn | Practice shows time used, no limit is specified |
| 3b, 20b, 4a, 4b, 18, 19, 5a, 6a | `qbank`, `paid-qbank` and its steps | As drawn | L9, L10, L11 |
| 7a, 7b | `paid-analytics`, `paid-coverage` | As drawn | No estimated completion, no readiness |
| 8a, 8b | `planner-new`, `paid-planner`, `planner-list` | As drawn | "Add task" adds a topic; no hours, mock days or revision days |
| 9, 10 | `paid-flashcards`, `-block`, `-module`, `study`, `study-answer` | As drawn | L7, L9; no Study settings |
| 11 to 14 | `paid-notes`, `paid-reader`, `paid-own-notes` | As drawn | L6, L8, L12; no High-yield or Mind map tab |
| 15 | `paid-quiz-builder` | As drawn | No "clinical scenario" option |
| 16, 17 | `paid-mocks`, `past-papers` | As drawn | L5, L8; past papers are placement only |
| 1a panels 10, 11 | `paid-planner` (emergency card), `ospe` | As drawn | Placement only |

## Correction run (23 Dec 2026): what changed against this map

Pictures: `docs/wireframe-correction/after`. Before: `docs/wireframe-rebuild/after`. Content and placement stay as mapped above; these are the differences:

| Screen | Change |
|---|---|
| Curriculum | No banner (24 Dec 2026): block cards, then tabs Modules / Learning objectives / Resources of the chosen block |
| Notes and Flashcards, modules and subjects | Picture at the right of the card, text at the left (p9b, p11a, p12b) |
| Flashcards home / block | Title above the block picture (p10a); "Your progress" at the top right; heart card in the block banner (p9b) |
| Mock Exams home | Same card as Notes and Flashcards: text left, picture right (24 Dec 2026) |
| All child pages | The drawn block, module and subject tabs inside a chosen block, module or subject are left out: the breadcrumb leads back up (24 Dec 2026) |
| Dashboard | The drawn Quick access tiles are left out: the sidebar and Quick actions already hold them (24 Dec 2026) |
| Analytics | One "Detailed breakdown" table on the coverage tab; the link to a second copy is gone (24 Dec 2026) |
| Planner without a plan | Opens the plan form (p8a) directly |
| Tutor Mode | No menu entry and no start page (23 Dec 2026): chosen in Quiz Builder, on a topic or in the MCQ Bank |
| Landing | No picture: the drawing in p2a is only 210 px wide and no landing file was supplied. The text is centred until one is |
| Log in, sign up | Not drawn. White and light blue, feature list at the left, form at the right |
| Footer | Not drawn; asked for in the brief. Plans only: the menu already holds the rest (24 Dec 2026) |

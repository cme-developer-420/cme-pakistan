import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Plate } from "@/components/Plate";
import { AskTile } from "@/components/AskTile";
import { Trend, type Point } from "@/components/Trend";
import { Banner, Bar, LockedLink, Ring, RingKey, subjectStyle, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getOpenTopics, placeOf, plural } from "@/lib/student/catalog";
import { getPlan } from "@/lib/student/planner";
import { attemptStats, getProgressRows, getStreak, getTodayActivity, topicState, trackerTree } from "@/lib/student/progress";
import { getReminders } from "@/lib/student/reminders";
import { idsIn, inOrder, summary } from "@/lib/student/scope";
import { addDays, pktDate, pktDay } from "@/lib/time";

type Attempt = { topic_id: string; is_correct: boolean; mode: string; created_at: string };
const QUICK: [string, IconName, string, string, string][] = [
  ["/qbank", "checkfile", "MCQ Bank", "Practise by topic", "#e4ebf7"], ["/notes", "file", "CME Notes", "Lecture and revision", "#e3f1ea"], ["/tutor", "play", "Tutor Mode", "Learn as you answer", "#ece8f5"],
  ["/mocks", "timer", "Mock Exam", "Timed, marked at once", "#f8ecd6"], ["/flashcards", "cards", "Flashcards", "Review what is due", "#f6e4e1"], ["/notes?kind=textbook", "book", "Textbook notes", "Only your topic's pages", "#e1ecf7"]];
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function Dashboard() {
  const v = await requireViewer(), sb = await createClient(), today = pktDate(), from = addDays(today, -13), paid = v.plan !== "free";
  const [cat, rows, streak, act, open, plan, rem, att, prof, marks] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(), getTodayActivity(), getOpenTopics(), getPlan(), getReminders(),
    sb.from("attempts").select("topic_id,is_correct,mode,created_at").order("created_at", { ascending: false }).limit(500),
    sb.from("profiles").select("university, college").eq("id", v.id).single(),
    sb.from("bookmarks").select("target_type, target_id").order("created_at", { ascending: false }).limit(12),
  ]);
  const answers = ((att.data ?? []) as Attempt[]).filter((a) => placeOf(cat, a.topic_id));
  const stats = attemptStats(rows), tree = trackerTree(cat, rows), ordered = inOrder(cat);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i)), by = new Map<string, Attempt[]>();
  for (const a of answers) { const d = pktDate(new Date(a.created_at)); by.set(d, [...(by.get(d) ?? []), a]); }
  const trend: Point[] = days.map((d) => { const a = by.get(d); return { label: short(d), value: a ? Math.round((a.filter((x) => x.is_correct).length / a.length) * 100) : null, note: a && plural(a.length, "answer") }; });

  // Resume: the topic last worked on until it is done, then the first one not done that this plan can open.
  const last = answers[0]?.topic_id;
  const todo = ordered.find((t) => cat.countOf(t.id).mcqs + cat.countOf(t.id).notes > 0 && (!open || open.has(t.id)) && topicState(cat, rows, t.id) !== "done");
  const next = placeOf(cat, last && topicState(cat, rows, last) !== "done" ? last : todo?.id ?? last ?? null);
  const block = next?.block ?? cat.blocks[0], cur = summary(cat, rows, idsIn(cat, { block: block?.id })), first = cat.modules.find((m) => m.block_id === block?.id);
  const nextSum = next && summary(cat, rows, [next.topic.id]);
  const goals = cat.topics.filter((t) => idsIn(cat, { block: block?.id }).includes(t.id));
  const goalsAll = goals.reduce((a, t) => a + t.learning_objectives.length, 0), goalsDone = goals.filter((t) => topicState(cat, rows, t.id) === "done").reduce((a, t) => a + t.learning_objectives.length, 0);
  const chips: [IconName, string][] = [["cap", `${v.year} MBBS`], ...(prof.data?.university ? [["building", prof.data.university] as [IconName, string]] : []), ...(block ? [["layers", `Current: ${block.title}`] as [IconName, string]] : [])];

  // One line per topic and day.
  const groups = new Map<string, { id: string; at: string; mode: string; n: number; right: number }>();
  for (const a of answers.slice(0, 200)) { const k = `${a.topic_id} ${pktDay(a.created_at)} ${a.mode}`, g = groups.get(k) ?? { id: a.topic_id, at: a.created_at, mode: a.mode, n: 0, right: 0 }; g.n++; if (a.is_correct) g.right++; groups.set(k, g); }
  const mcqMarks = (marks.data ?? []).filter((m) => m.target_type === "mcq").map((m) => m.target_id as string);
  const { data: stems } = mcqMarks.length ? await sb.from("mcqs").select("id, public_id, stem, topic_id").in("id", mcqMarks) : { data: [] };
  const saved = (marks.data ?? []).flatMap((m) => {
    const q = stems?.find((s) => s.id === m.target_id && placeOf(cat, s.topic_id)), n = cat.notes.find((x) => x.id === m.target_id);
    return q ? [{ id: q.id, icon: "checkfile" as IconName, t: q.stem, d: q.public_id as string, href: `/qbank/start?mcq=${q.id}&mode=tutor` }]
      : n ? [{ id: n.id, icon: "file" as IconName, t: n.title, d: placeOf(cat, n.topic_id)?.subject.title ?? "Notes", href: n.kind === "textbook" ? `/read/chapter/${n.id}?topic=${n.topic_id}` : `/read/note/${n.id}` }] : [];
  }).slice(0, 3);
  const mine = plan?.items.filter((i) => i.day === today).flatMap((i) => { const p = placeOf(cat, i.topic_id); return p ? [p] : []; }) ?? [];
  const deadlines = [...(plan && plan.ends_on >= today ? [{ d: plan.ends_on, t: `Finish ${plan.label}`, href: "/planner" }] : []), ...(rem.planEnds ? [{ d: pktDate(new Date(rem.planEnds)), t: "Your CME plan ends", href: "/plans" }] : [])].sort((a, b) => a.d.localeCompare(b.d));
  const accuracy = stats.attempts > 0 ? `${stats.accuracy}%` : null;
  const stat = (icon: IconName, label: string, value: React.ReactNode, sub: React.ReactNode, extra?: React.ReactNode) => <section className="stat" aria-label={label}><header><Icon name={icon} size={19} />{label}</header>{value !== null && <b>{value}</b>}{extra}<small>{sub}</small></section>;
  const none = (t: string) => <p className="none">{t}</p>;

  return (
    <div className="home">
      <Banner title={`Welcome back, ${v.name.split(" ")[0]}`} text="Continue your MBBS journey with Clinicals Made Easy." chips={chips} of={first?.title ?? "Foundation"} />

      <div className="stats" role="group" aria-label="Your figures">
        {stat("checkfile", "Today's questions", act.mcqs_answered || null, act.mcqs_answered ? "answered today" : "None answered yet today")}
        {stat("target", "Accuracy", accuracy, accuracy ? `${stats.correct} right of ${stats.attempts}` : "Starts with your first answer")}
        {stat("flame", "Study streak", streak.current ? plural(streak.current, "day") : null, streak.activeToday ? "Today is counted" : "One MCQ or note counts today")}
        {stat("cards", "Due reviews", paid && rem.due ? rem.due : null, paid ? (rem.due ? "flashcards to review" : "No cards are due") : <LockedLink label="On paid plans" />)}
        {stat("layers", "Coverage progress", tree.total.done ? `${tree.total.pct}%` : null, tree.total.done ? `${tree.total.done} of ${tree.total.total} topics` : "A topic counts when notes and MCQs are done", <Bar pct={tree.total.pct} />)}
        {stat("calendar", "Upcoming exam", null, "No exam date is set")}
      </div>

      <div className="home-grid">
        <section className="card resume" aria-label="Resume learning">
          <h2>{nextSum && (nextSum.tried > 0 || nextSum.doing) ? "Resume learning" : "Start learning"}</h2>
          <div className="resume-row"><div className="resume-pic"><Plate of={next?.subject.title ?? first?.title ?? "Foundation"} /></div><div>
          {next && nextSum ? (<>
            <h3>{next.topic.title}</h3><p>{next.block.title}, {next.subject.title}</p>
            {nextSum.mcqs > 0 && <><Bar pct={nextSum.mcqPct} /><small>{nextSum.tried ? `${nextSum.tried} of ${plural(nextSum.mcqs, "MCQ")} tried` : plural(nextSum.mcqs, "MCQ")}</small></>}
            <Link className="btn" href={`/topic/${next.topic.id}`}>Continue<span className="sr-only"> with {next.topic.title}</span><Icon name="arrow" size={17} /></Link>
          </>) : <><h3>{first?.title}</h3><p>{block?.title}, six subjects</p><Link className="btn" href={`/browse/${block?.id}?module=${first?.id}`}>Open<span className="sr-only"> {first?.title}</span><Icon name="arrow" size={17} /></Link></>}
          </div></div>
        </section>

        <section className="card" aria-label="Recommended weak topics">
          <h2>Recommended weak topics</h2>
          {!paid ? <p className="none">Worked out from your answers. <LockedLink label="On paid plans" /></p> : stats.weak.length === 0 ? none("None so far. A topic is weak after 5 questions with under 60% right.")
            : <ul className="lines">{stats.weak.slice(0, 3).map((w) => { const p = placeOf(cat, w.topicId)!, st = subjectStyle(p.subject.title); return (
              <li key={w.topicId}><span className="mini" style={{ background: st.tint, color: st.color }}><Icon name={st.icon} size={18} /></span><span className="grow"><b>{p.topic.title}</b><Bar pct={w.pct} color="var(--warn)" /><small>{w.pct}% right</small></span><Link className="btn-ghost" href={`/qbank/start?topic=${w.topicId}&mode=practice`}>Practise<span className="sr-only"> {p.topic.title}</span></Link></li>); })}</ul>}
        </section>

        <section className="card" aria-label="Current block progress">
          <h2>{block?.title} progress</h2>
          <div className="ring-row"><Ring size={116} total={cur.topics} parts={[[cur.done, "var(--done)"], [cur.doing, "var(--blue-mid)"]]} big={cur.done ? `${cur.pct}%` : <Icon name="layers" size={24} />} small={cur.done ? "Covered" : undefined} />
            <RingKey rows={[["Completed", cur.done, "var(--done)"], ["In progress", cur.doing, "var(--blue-mid)"], ["Not started", cur.todo, "var(--track)"]]} /></div>
          {goalsAll > 0 && <div className="goal"><span>Learning objectives</span><b>{goalsDone} of {goalsAll}</b><Bar pct={Math.round((goalsDone / goalsAll) * 100)} /></div>}
          <Link className="link" href={`/browse?block=${block?.id}`}>Open {block?.title}</Link>
        </section>

        <div className="home-side">
          <section className="card" aria-label="Bookmarks"><header><h2>Bookmarks</h2><Link className="link" href="/bookmarks">View all</Link></header>
            {saved.length ? <ul className="lines tight">{saved.map((s) => <li key={s.id}><Icon name={s.icon} size={18} /><Link className="grow" href={s.href} prefetch={false}><b>{s.t}</b><small>{s.d}</small></Link></li>)}</ul> : none("Notes and questions you save are kept here.")}</section>
          <section className="card" aria-label="Reminders"><h2>Reminders</h2>
            {rem.list.length ? <ul className="lines tight">{rem.list.slice(0, 3).map((r) => <li key={r.text}><Icon name={r.icon} size={18} /><Link className="grow" href={r.href}><b>{r.text}</b>{r.when && <small>{r.when}</small>}</Link></li>)}</ul> : none("Nothing is waiting for you.")}</section>
          <section className="card" aria-label="Upcoming deadlines"><h2>Upcoming deadlines</h2>
            {deadlines.length ? <ul className="lines tight">{deadlines.map((x, i) => <li key={x.t} className={i === 0 ? "soon" : ""}><Icon name="calendar" size={18} /><Link className="grow" href={x.href}><b>{x.t}</b><small>{pktDay(`${x.d}T12:00:00Z`)}</small></Link></li>)}</ul> : none("No dates are set.")}</section>
        </div>

        <section className="card" aria-label="Today's study plan">
          <header><h2>Today&apos;s study plan</h2>{plan && <Link className="link" href="/planner">Open planner</Link>}</header>
          {!paid ? <p className="none">A day-by-day plan for your topics. <LockedLink label="On paid plans" /></p>
            : !plan ? <><p className="none">You have no study plan. Pick your topics and a finish date to make one.</p><Link className="btn-ghost" href="/planner/new">Create a plan</Link></>
            : mine.length === 0 ? none("No topics are planned for today.")
            : <ul className="ticklist">{mine.map((p) => { const st = topicState(cat, rows, p.topic.id); return <li key={p.topic.id} className={st === "done" ? "on" : ""}><i>{st === "done" && <Icon name="check" size={13} />}</i><Link href={`/topic/${p.topic.id}`}><b>{p.topic.title}</b><small>{p.subject.title}</small></Link></li>; })}</ul>}
        </section>

        <section className="card" aria-label="Recent activity">
          <h2>Recent activity</h2>
          {groups.size === 0 ? none("Your sessions are listed here after your first answer.")
            : <ul className="lines">{[...groups.values()].slice(0, 4).map((g) => { const p = placeOf(cat, g.id)!; return <li key={g.id + g.at + g.mode}><span className="mini"><Icon name={g.mode === "mock" ? "timer" : g.mode === "tutor" ? "play" : "checkfile"} size={18} /></span><Link className="grow" href={`/topic/${g.id}`}><b>{p.topic.title}</b><small>{g.right} of {g.n} right, {pktDate(new Date(g.at)) === today ? "today" : pktDay(g.at)}</small></Link></li>; })}</ul>}
        </section>

        <section className="card" aria-label="Performance snapshot">
          <h2>Performance snapshot</h2>
          {trend.some((t) => t.value !== null) ? <Trend points={trend} label="Accuracy, last 14 days" /> : none("Your daily accuracy is drawn here once you answer questions.")}
          <dl className="trio"><div><dt>Accuracy</dt><dd>{accuracy ?? "None yet"}</dd></div><div><dt>Exam readiness</dt><dd>Not measured</dd></div><div><dt>CME rank</dt><dd>Not ranked</dd></div></dl>
        </section>
      </div>

      <section className="card" aria-label="Quick access"><h2>Quick access</h2>
        <ul className="quick">{QUICK.map(([href, i, t, d, c]) => <li key={href}><Link href={href} prefetch={href === "/tutor" ? false : undefined} style={{ ["--tint" as string]: c }}><i><Icon name={i} size={22} /></i><b>{t}</b><small>{d}</small></Link></li>)}
          <li><AskTile /></li></ul>
      </section>
    </div>
  );
}

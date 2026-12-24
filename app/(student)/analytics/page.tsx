import Link from "@/components/Link";
import { redirect } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Trend, type Point } from "@/components/Trend";
import { Tabs } from "@/components/Tabs";
import { Bar, Blank, MINORS_HINT, PageHead, Ring, RingKey, subjectStyle, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { getPlan } from "@/lib/student/planner";
import { WEAK_BELOW_PCT, WEAK_MIN_QUESTIONS, answersOn, attemptStats, getAnswerDays, getProgressRows, getStreak, topicState } from "@/lib/student/progress";
import { idsIn, inOrder, modulesOf, summary } from "@/lib/student/scope";
import { addDays, pktDate, pktDay } from "@/lib/time";
import { CoverTabs } from "./CoverTabs";

const TABS: [string, IconName, string][] = [["", "layers", "Syllabus coverage"], ["mcq", "target", "MCQ performance"], ["mock", "checkfile", "Mock test analysis"], ["time", "clock", "Study time"]];
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const time = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} hours` : plural(Math.max(1, Math.round(s / 60)), "minute"));
type Sure = { topic_id: string; is_correct: boolean; confidence: number };

/** Analytics: four tabs, each with its whole answer on it. Everything is counted from this student's own rows. */
export default async function Analytics({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string; show?: string }> }) {
  const sp = await searchParams, tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "";
  if (sp.view === "coverage") redirect(`/analytics${sp.show ? `?show=${encodeURIComponent(sp.show)}` : ""}`); // the coverage screen is the first tab now
  void getAnswerDays().catch(() => null); void getPlan().catch(() => null); // on their way while the plan is looked up
  const v = await requireViewer(), paid = v.plan !== "free";
  const sb = await createClient(), today = pktDate(), from = addDays(today, -13);
  const [cat, rows, streak, plan, counted, { data: sure }, { data: mocks }] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(), getPlan(), getAnswerDays(),
    tab === "mcq" && paid ? sb.from("attempts").select("topic_id,is_correct,confidence").not("confidence", "is", null).gte("created_at", `${from}T00:00:00+05:00`).order("created_at", { ascending: false }).limit(5000) : { data: [] },
    tab === "mock" && paid ? sb.from("mock_sessions").select("id,score,total,started_at,submitted_at,deadline_at,mock_exams(title)").not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(30) : { data: [] },
  ]);
  const rated = ((sure ?? []) as Sure[]).filter((a) => placeOf(cat, a.topic_id)), all = cat.topics.map((t) => t.id), total = summary(cat, rows, all), stats = attemptStats(rows);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i)), fortnight = answersOn(counted, days);
  const over = (list: string[], f: (a: ReturnType<typeof answersOn>) => number | null): Point[] => list.map((d) => { const a = answersOn(counted, [d]); return { label: short(d), value: f(a), note: a.answered ? plural(a.answered, "answer") : undefined }; });
  const doneAt = all.filter((id) => topicState(cat, rows, id) === "done").map((id) => ({ id, at: rows.get(id)?.completed_at })).filter((x): x is { id: string; at: string } => !!x.at).sort((a, b) => b.at.localeCompare(a.at));
  const none = (t: ReactNode) => <p className="none">{t}</p>, lock = (t: string) => <Blank icon="lock" title={t} action={<Link className="btn-ghost" href="/plans">See plans</Link>} />;
  const parts = (s: { done: number; topics: number }): [number, string][] => [[s.done, "var(--done)"]];
  /** Each subject once, with its topics of every module together. Every topic is in exactly one row, so the rows add up to the total. */
  const subjectsOf = (list: typeof cat.subjects) => [...new Set(list.map((s) => s.title))].map((title) => { const at = list.filter((s) => s.title === title).map((s) => s.id); return { title, topics: inOrder(cat).filter((t) => at.includes(t.subject_id)) }; });
  const subjects = subjectsOf(cat.subjects), idsOf = (s: { topics: { id: string }[] }) => s.topics.map((t) => t.id);

  // ---- one row of the coverage table ----
  const cells = (ids: string[]) => { if (!ids.length) return <span className="num none-yet">No topics yet</span>; const s = summary(cat, rows, ids); return <><span className="num">{`${s.done} of ${s.topics}`}</span><Bar pct={s.pct} /><span className="num">{`${s.pct}%`}</span></>; };
  const topicRow = (t: { id: string; title: string }) => { const st = topicState(cat, rows, t.id); return <Link key={t.id} href={`/topic/${t.id}`} className="cov-row leaf"><span className="cov-name"><i className={`state ${st}`}>{st === "done" && <Icon name="check" size={13} />}</i>{t.title}</span><span className="num">{st === "done" ? "Done" : st === "in_progress" ? "In progress" : ""}</span><Bar pct={summary(cat, rows, [t.id]).mcqPct} /><Icon name="chev" size={16} /></Link>; };
  const doneOf = (list: string[][]) => list.filter((ids) => { const s = summary(cat, rows, ids); return s.topics > 0 && s.done === s.topics; }).length;
  const subjectRow = (s: (typeof subjects)[number]) => { const st = subjectStyle(s.title); return <details key={s.title}><summary className="cov-row"><span className="cov-name" title={s.title === "Minors" ? MINORS_HINT : undefined}><Icon name="chev" size={16} /><span style={{ color: st.color, display: "grid" }}><Icon name={st.icon} size={19} /></span>{s.title}</span>{cells(idsOf(s))}</summary>{s.topics.length ? s.topics.map(topicRow) : <p className="none">No topics are published here.</p>}</details>; };
  const head = <div className="cov-row cov-head"><span>Syllabus</span><span>Topics done</span><span>Progress</span><span /></div>, sum = <div className="cov-row cov-total"><span className="cov-name">Total syllabus</span>{cells(all)}</div>;
  const twist = (key: string, name: string, ids: string[], inside: ReactNode, open = false) => <details key={key} open={open}><summary className="cov-row"><span className="cov-name"><Icon name="chev" size={16} />{name}</span>{cells(ids)}</summary>{inside}</details>;
  /** Block, module, subject: the count and the share at every step, all from the same topics. */
  const bySyllabus = cat.blocks.map((b, i) => twist(b.id, b.title, idsIn(cat, { block: b.id }), modulesOf(cat, b.id).map((m) => twist(m.id, m.title, idsIn(cat, { module: m.id }), cat.subjects.filter((s) => s.module_id === m.id).map((s) => { const st = subjectStyle(s.title); return <div key={s.id} className="cov-row leaf"><span className="cov-name" title={s.title === "Minors" ? MINORS_HINT : undefined}><span style={{ color: st.color, display: "grid" }}><Icon name={st.icon} size={18} /></span>{s.title}</span>{cells(idsIn(cat, { subject: s.id }))}</div>; }))), i === 0));
  const table = <CoverTabs title="Detailed breakdown" start={sp.show ?? ""} panels={[<>{head}{sum}{bySyllabus}</>, <>{head}{sum}{subjects.map(subjectRow)}</>, <>{head}{sum}{cat.topics.length ? inOrder(cat).map(topicRow) : none("No topics are published yet.")}</>]} />;

  // ================= right column, the same on every tab =================
  const week = days.slice(7), ends = week.map((d) => doneAt.filter((x) => pktDate(new Date(x.at)) <= d).length);
  const weekDone = doneAt.filter((x) => pktDate(new Date(x.at)) >= week[0]).length, spent = answersOn(counted, week).seconds, before = answersOn(counted, days.slice(0, 7)).seconds;
  const planned = plan ? plan.items.filter((i) => placeOf(cat, i.topic_id)) : [], pdone = planned.filter((i) => topicState(cat, rows, i.topic_id) === "done").length;
  const insight = (icon: IconName, t: string, d: string) => <li><span className="mini big"><Icon name={icon} size={24} /></span><span><b>{t}</b><small>{d}</small></span></li>;
  const side = (
    <div className="stack">
      <section className="card" aria-label="Recent activity"><h2>Recent activity</h2>{doneAt.length ? <ul className="lines tight">{doneAt.slice(0, 4).map((x) => { const p = placeOf(cat, x.id)!; return <li key={x.id}><i className="state done"><Icon name="check" size={13} /></i><Link className="grow" href={`/topic/${x.id}`}><b>{p.topic.title}</b><small>{`${p.subject.title}, ${p.mod.title}`}</small></Link><small>{pktDay(x.at)}</small></li>; })}</ul> : <Blank icon="check" title="No topic completed yet">A topic is complete when its notes and MCQs are both done.</Blank>}</section>
      <section className="card" aria-label="Weekly study trend"><h2>Weekly study trend</h2><p className="sub">Share of all topics done, last 7 days</p><Trend label="Syllabus coverage, last 7 days" points={week.map((d, i) => ({ label: short(d), value: Math.round((ends[i] / (all.length || 1)) * 100), note: `${ends[i]} of ${plural(all.length, "topic")}` }))} /></section>
      <section className="card" aria-label="Key insights"><h2>Key insights</h2><ul className="insights">
        {insight("chart", total.done ? `${total.pct}% of the syllabus covered` : "No topic covered yet", weekDone ? `${plural(weekDone, "topic")} in the last 7 days` : "None in the last 7 days")}
        {insight("clock", spent ? `${time(spent)} on questions` : "No question time this week", before ? `${time(before)} in the 7 days before` : "Counted while a question is open")}
        {insight("target", plan ? `${pdone} of ${plural(planned.length, "planned topic")} done` : "No finish date set", plan ? `${plan.label}, until ${short(plan.ends_on)}` : "Make a study plan to set one")}</ul></section>
    </div>);

  const bySubject = [...new Set(cat.subjects.map((s) => s.title))].map((t) => { const x = stats.topics.filter((q) => placeOf(cat, q.topicId)?.subject.title === t), n = x.reduce((a, q) => a + q.total, 0); return { t, n, pct: n ? Math.round((x.reduce((a, q) => a + q.right, 0) / n) * 100) : 0 }; }).filter((x) => x.n);
  const rate = (a: Sure[]) => (a.length ? Math.round((a.filter((x) => x.is_correct).length / a.length) * 100) : null);
  const figure = (l: string, val: string, d: string) => <div><span>{l}</span><b>{val}</b><small>{d}</small></div>;
  const main: Record<string, ReactNode> = {
    "": <>
      <section className="card cover-top" aria-label="Whole syllabus"><Ring size={148} total={total.topics} parts={parts(total)} big={total.pct} small="Covered" />
        <div className="grow"><h2>Whole syllabus</h2><p className="sub">A topic counts when its notes and its MCQs are both done.</p><RingKey rows={[["Covered", `${total.done} of ${total.topics}`, "var(--done)"], ["Remaining", `${total.topics - total.done} of ${total.topics}`, "var(--track)"]]} /></div>
        <ul className="totals counts">{([["layers", "Blocks finished", cat.blocks.map((x) => idsIn(cat, { block: x.id }))], ["book", "Modules finished", cat.modules.map((x) => idsIn(cat, { module: x.id }))], ["list", "Subjects finished", subjects.map(idsOf)]] as [IconName, string, string[][]][]).map(([i, l, every]) => [i, l, every.filter((ids) => ids.length)] as const).map(([i, l, sets]) => <li key={l}><Icon name={i} size={19} />{l}<b>{sets.length ? `${doneOf(sets)} of ${sets.length}` : "None yet"}</b></li>)}</ul></section>
      <section className="card" aria-label="By block"><div className="card-head"><Icon name="layers" size={24} /><h2 className="grow">By block</h2></div>
        <div className="three">{cat.blocks.map((b) => { const s = summary(cat, rows, idsIn(cat, { block: b.id })); return <Link key={b.id} href={`/browse?block=${b.id}`} className="block-cover"><b><Icon name="book" size={20} />{b.title}</b>{s.topics ? <><span className="row"><strong>{`${s.pct}%`}</strong><small>{`${s.done} of ${plural(s.topics, "topic")}`}</small></span><Bar pct={s.pct} /></> : <small>No topics yet</small>}</Link>; })}</div></section>
      {table}</>,
    mcq: stats.attempts === 0 ? <><section className="card figures" aria-label="MCQ figures">{figure("MCQs answered", "0", "0 different questions")}{figure("Accuracy", "Not yet", "Starts with your first answer")}{figure("Study streak", plural(streak.current, "day"), "One MCQ or note counts today")}</section>
      <section className="card" aria-label="Accuracy by day"><h2>Accuracy, last 14 days</h2><Trend label="Accuracy, last 14 days" points={over(days, (a) => a.pct)} /></section>
      <section className="card" aria-label="MCQ performance"><Blank icon="target" title="Your results by subject start with your first answer" action={<Link className="btn" href="/qbank">Open MCQ Bank</Link>} /></section></> : <>
      <section className="card figures" aria-label="MCQ figures">{figure("MCQs answered", stats.attempts.toLocaleString("en-US"), plural(stats.distinct, "different question"))}{figure("Accuracy", `${stats.accuracy}%`, `${stats.correct} right, ${stats.wrong} wrong`)}{figure("Study streak", plural(streak.current, "day"), streak.best ? `Best: ${plural(streak.best, "day")}` : "One MCQ or note starts it")}</section>
      <section className="card" aria-label="Accuracy by day"><h2>Accuracy, last 14 days</h2>{fortnight.answered ? <Trend label="Accuracy, last 14 days" points={over(days, (a) => a.pct)} /> : none("No answers in the last 14 days.")}</section>
      <section className="card" aria-label="Accuracy by subject"><h2>Accuracy by subject</h2>{!paid ? lock("Which subjects are strong and which need work.") : <ul className="bars">{bySubject.sort((a, b) => a.pct - b.pct).map((x) => <li key={x.t}><b>{x.t}</b><Bar pct={x.pct} color={x.pct < WEAK_BELOW_PCT ? "var(--warn)" : undefined} /><span className="num">{`${x.pct}% of ${x.n}`}</span></li>)}</ul>}</section>
      <section className="card" aria-label="How sure you were"><h2>How sure you were, last 14 days</h2>{!paid ? lock("How often you are right when you feel sure.") : rated.length ? <ul className="bars">{[[3, "Sure"], [2, "Fairly sure"], [1, "Not sure"]].map(([c, l]) => { const a = rated.filter((x) => x.confidence === c); return a.length > 0 && <li key={c}><b>{l}</b><Bar pct={rate(a)!} /><span className="num">{`${rate(a) ?? ""}% of ${a.length}`}</span></li>; })}</ul> : none("Pick how sure you are under a question and it is compared here.")}</section>
      <section className="card" aria-label="Weak topics"><div className="card-head"><h2 className="grow">Topics to go over again</h2>{paid && stats.wrong > 0 && <Link className="link" href="/bookmarks?show=mistakes">Mistake Book</Link>}</div>{!paid ? lock("Worked out from your answers.") : stats.weak.length === 0 ? none(`None so far. A topic is listed after ${WEAK_MIN_QUESTIONS} questions with under ${WEAK_BELOW_PCT}% right.`) : <ul className="lines">{stats.weak.slice(0, 8).map((w) => { const p = placeOf(cat, w.topicId)!; return <li key={w.topicId}><Link className="grow" href={`/topic/${w.topicId}`}><b>{p.topic.title}</b><small>{`${p.subject.title}, ${p.mod.title}`}</small></Link><small>{`${w.right} of ${w.total} right`}</small></li>; })}</ul>}</section></>,
    mock: <section className="card" aria-label="Mock test analysis"><h2>Your scores</h2>{!paid ? lock("Your score in every mock exam, side by side.") : !mocks?.length ? <Blank icon="checkfile" title="No mock exam taken yet" action={<Link className="btn" href="/mocks">Open Mock Exams</Link>}>Your scores are compared here.</Blank> : <>
      {mocks.length > 1 && <Trend label="Mock exam scores, oldest to newest" points={[...mocks].reverse().map((m) => ({ label: pktDay(m.submitted_at), value: Math.round((m.score / (m.total || 1)) * 100), note: `${m.score} of ${m.total}` }))} />}
      <ul className="lines">{mocks.map((m) => <li key={m.id}><Icon name="checkfile" size={21} /><Link className="grow" href={`/mock/${m.id}/result`}><b>{(m.mock_exams as unknown as { title: string } | null)?.title ?? "Mock exam"}</b><small>{`${pktDay(m.submitted_at)}, ${time((Math.min(+new Date(m.submitted_at), +new Date(m.deadline_at)) - +new Date(m.started_at)) / 1000)}`}</small></Link><b>{`${m.score ?? ""} of ${m.total ?? ""}`}</b></li>)}</ul></>}</section>,
    time: !paid ? <section className="card" aria-label="Study time">{lock("Your time on questions, day by day.")}</section> : fortnight.seconds === 0 ? <section className="card" aria-label="Study time">{none("Time is counted while a question is open. Nothing was recorded in the last 14 days.")}</section> : (() => {
      const pts = over(days, (a) => (a.answered ? Math.round(a.seconds / 60) : null)), most = Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.value ?? 0)) / 10) * 10);
      const per = subjects.map((s) => ({ t: s.title, s: answersOn(counted.filter((r) => idsOf(s).includes(r.topic_id)), days).seconds })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
      return <><section className="card figures" aria-label="Study time figures">{figure("Last 7 days", spent ? time(spent) : "None", "on questions")}{figure("Last 14 days", time(fortnight.seconds), "on questions")}{figure("Per question", `${Math.round(fortnight.seconds / (fortnight.answered || 1))} seconds`, "on average")}</section>
        <section className="card" aria-label="Minutes by day"><h2>Minutes on questions, last 14 days</h2><Trend label="Minutes on questions, last 14 days" unit=" min" max={most} points={pts} /></section>
        <section className="card" aria-label="Time by subject"><h2>By subject</h2><ul className="bars">{per.map((x) => <li key={x.t}><b>{x.t}</b><Bar pct={Math.round((x.s / per[0].s) * 100)} /><span className="num">{time(x.s)}</span></li>)}</ul></section></>; })(),
  };
  return (
    <>
      <PageHead icon="chart" title="Analytics" text="Your progress and your results, counted from your own work." />
      <Tabs label="Analytics" at={tab} items={TABS.map(([key, icon, label]) => ({ key, icon, label, href: key ? `/analytics?tab=${key}` : "/analytics" }))} />
      <div className="split wide-left"><div className="stack"><Fragment key={tab}>{main[tab]}</Fragment></div>{side}</div>
    </>);
}

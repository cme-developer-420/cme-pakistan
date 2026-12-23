import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Trend, type Point } from "@/components/Trend";
import { Bar, Blank, Crumbs, MINORS_HINT, Ring, RingKey, subjectStyle, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { getPlan } from "@/lib/student/planner";
import { WEAK_BELOW_PCT, WEAK_MIN_QUESTIONS, attemptStats, getProgressRows, getStreak, topicState } from "@/lib/student/progress";
import { idsIn, modulesOf, summary } from "@/lib/student/scope";
import { addDays, pktDate, pktDay } from "@/lib/time";
import { TreeButtons } from "./TreeButtons";

const TABS: [string, IconName, string][] = [["", "layers", "Syllabus coverage"], ["mcq", "target", "MCQ performance"], ["mock", "checkfile", "Mock test analysis"], ["time", "clock", "Study time"]];
const SHOW = [["", "All"], ["modules", "Modules"], ["subjects", "Subjects"], ["topics", "Topics"]] as const;
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const time = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} hours` : plural(Math.max(1, Math.round(s / 60)), "minute"));
type Attempt = { topic_id: string; is_correct: boolean; seconds: number | null; confidence: number | null; assisted: boolean; created_at: string };

/** Analytics: four drawn tabs, plus the full syllabus coverage screen behind "View detailed breakdown". Everything is counted from this student's own rows. */
export default async function Analytics({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string; show?: string }> }) {
  const sp = await searchParams, v = await requireViewer(), paid = v.plan !== "free", tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "", coverage = sp.view === "coverage";
  const sb = await createClient(), today = pktDate(), from = addDays(today, -13), full = tab === "mcq" || tab === "time" || tab === "";
  const [cat, rows, streak, plan, { data: att }, { data: mocks }] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(), getPlan(),
    full ? sb.from("attempts").select("topic_id,is_correct,seconds,confidence,assisted,created_at").gte("created_at", `${from}T00:00:00+05:00`).order("created_at", { ascending: false }).limit(5000) : { data: [] },
    tab === "mock" && paid ? sb.from("mock_sessions").select("id,score,total,started_at,submitted_at,deadline_at,mock_exams(title)").not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(30) : { data: [] },
  ]);
  const answers = ((att ?? []) as Attempt[]).filter((a) => placeOf(cat, a.topic_id)), all = cat.topics.map((t) => t.id), total = summary(cat, rows, all), stats = attemptStats(rows);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i)), day = (a: Attempt) => pktDate(new Date(a.created_at));
  const over = (list: string[], f: (a: Attempt[]) => number | null): Point[] => list.map((d) => { const a = answers.filter((x) => day(x) === d); return { label: short(d), value: f(a), note: a.length ? plural(a.length, "answer") : undefined }; });
  const doneAt = all.filter((id) => topicState(cat, rows, id) === "done").map((id) => ({ id, at: rows.get(id)?.completed_at })).filter((x): x is { id: string; at: string } => !!x.at).sort((a, b) => b.at.localeCompare(a.at));
  const none = (t: ReactNode) => <p className="none">{t}</p>, lock = (t: string) => <Blank icon="lock" title={t} action={<Link className="btn-ghost" href="/plans">See plans</Link>} />;
  const parts = (s: { done: number; topics: number }): [number, string][] => [[s.done, "var(--done)"]];
  const kids = { b: (id: string) => modulesOf(cat, id), m: (id: string) => cat.subjects.filter((s) => s.module_id === id), s: (id: string) => cat.topics.filter((t) => t.subject_id === id) };

  // ---- one row of the coverage table ----
  const cells = (ids: string[], count?: string) => { const s = summary(cat, rows, ids); return <><span className="num">{count ?? (s.topics ? `${s.done} of ${s.topics}` : "")}</span><Bar pct={s.pct} /><span className="num">{`${s.pct}%`}</span></>; };
  const topicRow = (t: { id: string; title: string }) => { const st = topicState(cat, rows, t.id); return <Link key={t.id} href={`/topic/${t.id}`} className="cov-row leaf"><span className="cov-name"><i className={`state ${st}`}>{st === "done" && <Icon name="check" size={13} />}</i>{t.title}</span><span className="num">{st === "done" ? "Done" : st === "in_progress" ? "In progress" : ""}</span><Bar pct={summary(cat, rows, [t.id]).mcqPct} /><Icon name="chev" size={16} /></Link>; };
  const name = (icon: IconName, t: string, color?: string) => <span className="cov-name" title={t === "Minors" ? MINORS_HINT : undefined}><Icon name="chev" size={16} /><span style={{ color, display: "grid" }}><Icon name={icon} size={19} /></span>{t}</span>;
  const doneOf = (list: string[][]) => list.filter((ids) => { const s = summary(cat, rows, ids); return s.topics > 0 && s.done === s.topics; }).length;
  const subjectRow = (s: { id: string; title: string }) => { const st = subjectStyle(s.title), ts = kids.s(s.id); return <details key={s.id}><summary className="cov-row">{name(st.icon, s.title, st.color)}{cells(ts.map((t) => t.id))}</summary>{ts.length ? ts.map(topicRow) : <p className="none">No topics are published here.</p>}</details>; };
  const tree = (deep: boolean) => cat.blocks.map((b, i) => (
    <details key={b.id} open={i === 0} className="cov-block"><summary className="cov-row">{name("book", b.title)}{cells(idsIn(cat, { block: b.id }), deep ? `${doneOf(kids.b(b.id).map((m) => idsIn(cat, { module: m.id })))} of ${plural(kids.b(b.id).length, "module")}` : undefined)}</summary>
      {kids.b(b.id).map((m, j) => <details key={m.id} open={j === 0}><summary className="cov-row">{name("layers", m.title)}{cells(idsIn(cat, { module: m.id }), deep ? `${doneOf(kids.m(m.id).map((s) => idsIn(cat, { subject: s.id })))} of ${plural(kids.m(m.id).length, "subject")}` : undefined)}</summary>{kids.m(m.id).map(subjectRow)}</details>)}</details>));
  const flat = (key: string, icon: IconName, t: string, where: string, ids: string[], href: string, color?: string) => <Link key={key} href={href} className="cov-row"><span className="cov-name"><span style={{ color, display: "grid" }}><Icon name={icon} size={19} /></span><span>{t}<small>{where}</small></span></span>{cells(ids)}</Link>;
  const list = (show: string) => show === "modules" ? cat.modules.map((m) => { const b = cat.blocks.find((x) => x.id === m.block_id)!; return flat(m.id, "layers", m.title, b.title, idsIn(cat, { module: m.id }), `/browse/${b.id}?module=${m.id}`); })
    : show === "subjects" ? cat.modules.flatMap((m) => kids.m(m.id).map((s) => flat(s.id, subjectStyle(s.title).icon, s.title, m.title, idsIn(cat, { subject: s.id }), `/browse/${m.block_id}?module=${m.id}&subject=${s.id}`, subjectStyle(s.title).color)))
    : show === "topics" ? (cat.topics.length ? cat.topics.map(topicRow) : none("No topics are published yet.")) : tree(false);
  const head = (a: string, b: string) => <div className="cov-row cov-head"><span>Syllabus</span><span>{a}</span><span>{b}</span><span /></div>;

  // ================= full syllabus coverage =================
  if (coverage) {
    const b = cat.blocks.find((x) => summary(cat, rows, idsIn(cat, { block: x.id })).doing + summary(cat, rows, idsIn(cat, { block: x.id })).done > 0) ?? cat.blocks[0], bs = summary(cat, rows, idsIn(cat, { block: b?.id }));
    const count = (icon: IconName, label: string, sets: string[][]) => { const n = doneOf(sets), pct = sets.length ? Math.round((n / sets.length) * 100) : 0; return <section className="stat" aria-label={label}><span className="mini round"><Icon name={icon} size={20} /></span><header>{label}</header><b>{`${n} of ${sets.length}`}</b><Bar pct={pct} /></section>; };
    const mods = b ? kids.b(b.id) : [], subs = mods.flatMap((m) => kids.m(m.id));
    const full = [...cat.modules.map((m) => ({ t: `${m.title} module`, s: summary(cat, rows, idsIn(cat, { module: m.id })) })), ...cat.modules.flatMap((m) => kids.m(m.id).map((s) => ({ t: `${s.title} in ${m.title}`, s: summary(cat, rows, idsIn(cat, { subject: s.id })) })))].filter((x) => x.s.done > 0).sort((a, z) => z.s.pct - a.s.pct).slice(0, 3);
    return (
      <>
        <Crumbs items={[["Analytics", "/analytics"], ["Syllabus coverage"]]} />
        <div className="page-title-row"><span className="mini big navy"><Icon name="layers" size={30} /></span><div><h1>Syllabus coverage</h1><p>A topic is covered when its notes and its MCQs are both done.</p></div></div>
        <div className="stats five">
          <section className="stat lead" aria-label="Overall syllabus"><span className="mini round"><Icon name="target" size={20} /></span><header>Overall syllabus</header><b>{`${total.pct}%`}</b><Bar pct={total.pct} /></section>
          {count("layers", "Blocks", cat.blocks.map((x) => idsIn(cat, { block: x.id })))}{count("layers", "Modules", cat.modules.map((x) => idsIn(cat, { module: x.id })))}{count("book", "Subjects", cat.subjects.map((x) => idsIn(cat, { subject: x.id })))}{count("list", "Topics", all.map((id) => [id]))}
        </div>
        <div className="split wide-left">
          <section className="card cov" aria-label="Syllabus tree"><div className="card-head"><Icon name="layers" size={26} /><div className="grow"><h2>Syllabus tree</h2><p>Every level updates by itself.</p></div><TreeButtons /></div>{head("Completion", "Progress")}{tree(true)}</section>
          <div className="stack">
            <section className="card" aria-label="Coverage overview"><h2>Coverage overview</h2><div className="ring-row"><Ring total={total.topics} parts={parts(total)} big={`${total.pct}%`} small="Covered" /><RingKey rows={[["Covered", total.done, "var(--done)"], ["Remaining", total.topics - total.done, "var(--track)"]]} /></div></section>
            <section className="card" aria-label="Block-wise progress"><h2>Block-wise progress</h2><ul className="bars">{cat.blocks.map((x) => { const s = summary(cat, rows, idsIn(cat, { block: x.id })); return <li key={x.id}><b>{x.title}</b><Bar pct={s.pct} /><span className="num">{s.topics ? `${s.done} of ${s.topics}` : "No topics"}</span></li>; })}</ul></section>
            {b && <section className="card" aria-label={`Details of ${b.title}`}><h2>{`Details, ${b.title}`}</h2><ul className="totals"><li><Icon name="layers" size={20} />Modules<b>{`${doneOf(mods.map((m) => idsIn(cat, { module: m.id })))} of ${mods.length}`}</b></li><li><Icon name="book" size={20} />Subjects<b>{`${doneOf(subs.map((s) => idsIn(cat, { subject: s.id })))} of ${subs.length}`}</b></li><li><Icon name="list" size={20} />Topics<b>{`${bs.done} of ${bs.topics}`}</b></li></ul></section>}
            <section className="card good" aria-label="Completion insight"><h2>Completion insight</h2>{full.length ? <ul className="ticks">{full.map((x) => <li key={x.t}><Icon name="check" size={17} />{`${x.t}: ${x.s.done === x.s.topics ? "fully covered" : `${x.s.pct}% covered`}`}</li>)}</ul> : none("Nothing is covered yet. Finish the notes and MCQs of one topic to start.")}</section>
          </div>
        </div>
      </>);
  }

  // ================= right column, the same on every tab =================
  const week = days.slice(7), ends = week.map((d) => doneAt.filter((x) => pktDate(new Date(x.at)) <= d).length), secs = (ds: string[]) => answers.filter((a) => ds.includes(day(a))).reduce((n, a) => n + (a.seconds ?? 0), 0);
  const weekDone = doneAt.filter((x) => pktDate(new Date(x.at)) >= week[0]).length, spent = secs(week), before = secs(days.slice(0, 7));
  const planned = plan ? plan.items.filter((i) => placeOf(cat, i.topic_id)) : [], pdone = planned.filter((i) => topicState(cat, rows, i.topic_id) === "done").length;
  const insight = (icon: IconName, t: string, d: string) => <li><span className="mini big"><Icon name={icon} size={24} /></span><span><b>{t}</b><small>{d}</small></span></li>;
  const side = (
    <div className="stack">
      <section className="card" aria-label="Recent activity"><h2>Recent activity</h2>{doneAt.length ? <ul className="lines tight">{doneAt.slice(0, 4).map((x) => { const p = placeOf(cat, x.id)!; return <li key={x.id}><i className="state done"><Icon name="check" size={13} /></i><Link className="grow" href={`/topic/${x.id}`}><b>{p.topic.title}</b><small>{`${p.subject.title}, ${p.mod.title}`}</small></Link><small>{pktDay(x.at)}</small></li>; })}</ul> : <Blank icon="check" title="No topic completed yet">A topic is complete when its notes and MCQs are both done.</Blank>}</section>
      <section className="card" aria-label="Weekly study trend"><h2>Weekly study trend</h2><p className="sub">Syllabus coverage, last 7 days</p><Trend label="Syllabus coverage, last 7 days" points={week.map((d, i) => ({ label: short(d), value: Math.round((ends[i] / (all.length || 1)) * 100), note: `${ends[i]} of ${all.length} topics` }))} /></section>
      <section className="card" aria-label="Key insights"><h2>Key insights</h2><ul className="insights">
        {insight("chart", total.done ? `${total.pct}% of the syllabus covered` : "No topic covered yet", weekDone ? `${plural(weekDone, "topic")} in the last 7 days` : "None in the last 7 days")}
        {insight("clock", spent ? `${time(spent)} on questions` : "No question time this week", before ? `${time(before)} in the 7 days before` : "Counted while a question is open")}
        {insight("target", plan ? `${pdone} of ${plural(planned.length, "planned topic")} done` : "No finish date set", plan ? `${plan.label}, until ${short(plan.ends_on)}` : "Make a study plan to set one")}</ul></section>
    </div>);

  const bySubject = [...new Set(cat.subjects.map((s) => s.title))].map((t) => { const x = stats.topics.filter((q) => placeOf(cat, q.topicId)?.subject.title === t), n = x.reduce((a, q) => a + q.total, 0); return { t, n, pct: n ? Math.round((x.reduce((a, q) => a + q.right, 0) / n) * 100) : 0 }; }).filter((x) => x.n);
  const rate = (a: Attempt[]) => (a.length ? Math.round((a.filter((x) => x.is_correct).length / a.length) * 100) : null);
  const figure = (l: string, val: string, d: string) => <div><span>{l}</span><b>{val}</b><small>{d}</small></div>;
  const main: Record<string, ReactNode> = {
    "": <>
      <section className="card cover-top" aria-label="Total syllabus covered"><Ring size={148} total={total.topics} parts={parts(total)} big={`${total.pct}%`} small="Covered" />
        <div className="grow"><h2>Total syllabus covered</h2><p className="sub">{`Across ${cat.blocks.map((b) => b.title).join(", ")}`}</p><RingKey rows={[["Covered", `${total.done} of ${total.topics}`, "var(--done)"], ["Remaining", `${total.topics - total.done} of ${total.topics}`, "var(--track)"]]} /></div>
        <p className="good-note"><Icon name="target" size={24} /><span><b>{total.done ? `You have covered ${total.pct}% of your syllabus` : "Your syllabus starts with one topic"}</b>{total.done ? `${plural(total.topics - total.done, "topic")} to go.` : "Do its notes and its MCQs, and it counts here."}</span></p></section>
      <section className="card" aria-label="Block coverage"><div className="card-head"><Icon name="layers" size={24} /><h2 className="grow">Block coverage</h2><Link className="link" href="/analytics?view=coverage">View detailed breakdown</Link></div>
        <div className="three">{cat.blocks.map((b) => { const s = summary(cat, rows, idsIn(cat, { block: b.id })); return <Link key={b.id} href={`/browse?block=${b.id}`} className="block-cover"><b><Icon name="book" size={20} />{b.title}</b><span className="row"><strong>{`${s.pct}%`}</strong><small>{`${s.done} of ${s.topics} topics`}</small></span><Bar pct={s.pct} /></Link>; })}</div></section>
      <section className="card cov" aria-label="Detailed syllabus coverage"><div className="card-head"><Icon name="list" size={24} /><h2 className="grow">Detailed syllabus coverage</h2><nav className="seg small" aria-label="Show">{SHOW.map(([k, l]) => <Link key={k} scroll={false} href={k ? `/analytics?show=${k}` : "/analytics"} aria-current={(sp.show ?? "") === k ? "page" : undefined}>{l}</Link>)}</nav></div>{head("Coverage", "Progress")}{list(sp.show ?? "")}</section></>,
    mcq: stats.attempts === 0 ? <><section className="card figures" aria-label="MCQ figures">{figure("MCQs answered", "0", "0 different questions")}{figure("Accuracy", "0%", "0 right, 0 wrong")}{figure("Study streak", plural(streak.current, "day"), "One MCQ or note counts today")}</section>
      <section className="card" aria-label="Accuracy by day"><h2>Accuracy, last 14 days</h2><Trend label="Accuracy, last 14 days" points={over(days, rate)} /></section>
      <section className="card" aria-label="MCQ performance"><Blank icon="target" title="Your results by subject start with your first answer" action={<Link className="btn" href="/qbank">Open MCQ Bank</Link>} /></section></> : <>
      <section className="card figures" aria-label="MCQ figures">{figure("MCQs answered", stats.attempts.toLocaleString("en-US"), plural(stats.distinct, "different question"))}{figure("Accuracy", `${stats.accuracy}%`, `${stats.correct} right, ${stats.wrong} wrong`)}{figure("Study streak", plural(streak.current, "day"), streak.best ? `Best: ${plural(streak.best, "day")}` : "One MCQ or note starts it")}</section>
      <section className="card" aria-label="Accuracy by day"><h2>Accuracy, last 14 days</h2>{answers.length ? <Trend label="Accuracy, last 14 days" points={over(days, rate)} /> : none("No answers in the last 14 days.")}</section>
      <section className="card" aria-label="Accuracy by subject"><h2>Accuracy by subject</h2>{!paid ? lock("Which subjects are strong and which need work.") : <ul className="bars">{bySubject.sort((a, b) => a.pct - b.pct).map((x) => <li key={x.t}><b>{x.t}</b><Bar pct={x.pct} color={x.pct < WEAK_BELOW_PCT ? "var(--warn)" : undefined} /><span className="num">{`${x.pct}% of ${x.n}`}</span></li>)}</ul>}</section>
      <section className="card" aria-label="How sure you were"><h2>How sure you were, last 14 days</h2>{!paid ? lock("How often you are right when you feel sure.") : answers.some((a) => a.confidence) ? <ul className="bars">{[[3, "Sure"], [2, "Fairly sure"], [1, "Not sure"]].map(([c, l]) => { const a = answers.filter((x) => x.confidence === c); return a.length > 0 && <li key={c}><b>{l}</b><Bar pct={rate(a)!} /><span className="num">{`${rate(a) ?? ""}% of ${a.length}`}</span></li>; })}</ul> : none("Pick how sure you are under a question and it is compared here.")}</section>
      <section className="card" aria-label="Weak topics"><div className="card-head"><h2 className="grow">Topics to go over again</h2>{paid && stats.wrong > 0 && <Link className="link" href="/bookmarks?show=mistakes">Mistake Book</Link>}</div>{!paid ? lock("Worked out from your answers.") : stats.weak.length === 0 ? none(`None so far. A topic is listed after ${WEAK_MIN_QUESTIONS} questions with under ${WEAK_BELOW_PCT}% right.`) : <ul className="lines">{stats.weak.slice(0, 8).map((w) => { const p = placeOf(cat, w.topicId)!; return <li key={w.topicId}><Link className="grow" href={`/topic/${w.topicId}`}><b>{p.topic.title}</b><small>{`${p.subject.title}, ${p.mod.title}`}</small></Link><small>{`${w.right} of ${w.total} right`}</small></li>; })}</ul>}</section></>,
    mock: <section className="card" aria-label="Mock test analysis"><h2>Mock test analysis</h2>{!paid ? lock("Your score in every mock exam, side by side.") : !mocks?.length ? <Blank icon="checkfile" title="No mock exam taken yet" action={<Link className="btn" href="/mocks">Open Mock Exams</Link>}>Your scores are compared here.</Blank> : <>
      {mocks.length > 1 && <Trend label="Mock exam scores, oldest to newest" points={[...mocks].reverse().map((m) => ({ label: pktDay(m.submitted_at), value: Math.round((m.score / (m.total || 1)) * 100), note: `${m.score} of ${m.total}` }))} />}
      <ul className="lines">{mocks.map((m) => <li key={m.id}><Icon name="checkfile" size={21} /><Link className="grow" href={`/mock/${m.id}/result`}><b>{(m.mock_exams as unknown as { title: string } | null)?.title ?? "Mock exam"}</b><small>{`${pktDay(m.submitted_at)}, ${time((Math.min(+new Date(m.submitted_at), +new Date(m.deadline_at)) - +new Date(m.started_at)) / 1000)}`}</small></Link><b>{`${m.score ?? ""} of ${m.total ?? ""}`}</b></li>)}</ul></>}</section>,
    time: !paid ? <section className="card" aria-label="Study time"><h2>Study time</h2>{lock("Your time on questions, day by day.")}</section> : secs(days) === 0 ? <section className="card" aria-label="Study time"><h2>Study time</h2>{none("Time is counted while a question is open. Nothing was recorded in the last 14 days.")}</section> : (() => {
      const pts = over(days, (a) => Math.round(a.reduce((n, x) => n + (x.seconds ?? 0), 0) / 60)), most = Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.value ?? 0)) / 10) * 10);
      const per = [...new Set(answers.map((a) => placeOf(cat, a.topic_id)!.subject.title))].map((t) => ({ t, s: answers.filter((a) => placeOf(cat, a.topic_id)!.subject.title === t).reduce((n, a) => n + (a.seconds ?? 0), 0) })).sort((a, b) => b.s - a.s);
      return <><section className="card figures" aria-label="Study time figures">{figure("Last 7 days", spent ? time(spent) : "None", "on questions")}{figure("Last 14 days", time(secs(days)), "on questions")}{figure("Per question", `${Math.round(secs(days) / (answers.length || 1))} seconds`, "on average")}</section>
        <section className="card" aria-label="Minutes by day"><h2>Minutes on questions, last 14 days</h2><Trend label="Minutes on questions, last 14 days" unit=" min" max={most} points={pts} /></section>
        <section className="card" aria-label="Time by subject"><h2>By subject</h2><ul className="bars">{per.map((x) => <li key={x.t}><b>{x.t}</b><Bar pct={Math.round((x.s / per[0].s) * 100)} /><span className="num">{time(x.s)}</span></li>)}</ul></section></>; })(),
  };
  return (
    <>
      <div className="page-title-row"><span className="mini big navy"><Icon name="chart" size={30} /></span><div><h1>Analytics</h1><p>Your syllabus coverage and your results, from your own work.</p></div></div>
      <div className="split wide-left"><div className="stack"><nav className="pill-tabs" aria-label="Analytics">{TABS.map(([k, i, l]) => <Link key={k} href={k ? `/analytics?tab=${k}` : "/analytics"} aria-current={k === tab ? "page" : undefined}><Icon name={i} size={19} />{l}</Link>)}</nav>{main[tab]}</div>{side}</div>
    </>);
}

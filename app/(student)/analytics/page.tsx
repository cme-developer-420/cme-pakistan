import Link from "next/link";
import { Bar, Empty, LockedLink, MINORS_HINT, StatePill, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog, plural } from "@/lib/student/catalog";
import { WEAK_BELOW_PCT, WEAK_MIN_QUESTIONS, attemptStats, getProgressRows, getStreak, getTodayActivity, topicState, trackerTree } from "@/lib/student/progress";

export default async function Analytics() {
  const viewer = await requireViewer();
  const [cat, rows, today, streak] = await Promise.all([getCatalog(), getProgressRows(), getTodayActivity(), getStreak()]);
  const stats = attemptStats(rows), tree = trackerTree(cat, rows);
  const topicTitle = (id: string) => cat.topics.find((t) => t.id === id)?.title ?? "Topic";
  const acc = new Map(stats.topics.map((t) => [t.topicId, t]));
  // Only figures that exist: nobody is shown a 0% they did not earn.
  const tiles = [
    stats.attempts > 0 && { label: "MCQs answered", value: stats.attempts.toLocaleString("en-US"), sub: plural(stats.distinct, "different question") },
    stats.attempts > 0 && { label: "Accuracy", value: `${stats.accuracy}%`, sub: `${stats.correct} right, ${stats.wrong} wrong` },
    tree.total.done > 0 && { label: "Topics done", value: tree.total.done, sub: `of ${tree.total.total} in the syllabus` },
    streak.current > 0 && { label: "Study streak", value: plural(streak.current, "day"), sub: `Best: ${plural(streak.best, "day")}` },
  ].filter((t) => !!t);
  const did = [today.mcqs_answered && plural(today.mcqs_answered, "MCQ") + " answered", today.notes_opened && plural(today.notes_opened, "note") + " opened", today.notes_done && plural(today.notes_done, "topic") + " with notes done"].filter(Boolean);
  const progress = (n: { done: number; total: number; pct: number }, color?: string) => <>{n.done > 0 ? <span className="tree-bar"><Bar pct={n.pct} color={color} /></span> : <span />}<small>{n.total ? `${n.done} of ${n.total}` : ""}</small></>;
  return (
    <>
      <h1 className="page-title">Analytics</h1>
      {tiles.length === 0
        ? <div style={{ marginTop: 20 }}><Empty icon="chart" title="Your progress starts with one question" href={cat.topics.length ? "/qbank" : "/browse"} action={cat.topics.length ? "Open MCQ Bank" : "See the curriculum"}>After your first MCQ or note, this page shows how much you have covered and which topics need another look.</Empty></div>
        : <div className="figures">{tiles.map((t) => <div key={t.label}><span>{t.label}</span><b>{t.value}</b><small>{t.sub}</small></div>)}</div>}

      <div className={tiles.length ? "grid-topic" : undefined} style={{ marginTop: 24 }}>
        <section className="card" aria-label="Syllabus tracker">
          <h2>Syllabus tracker</h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>A topic counts when its notes and its MCQs are both done.</p>
          {tree.blocks.map((b) => (
            <details key={b.id} className="tree" open={b.done > 0}>
              <summary><span>{b.title}</span>{progress(b)}</summary>
              {b.modules.map((m) => (
                <details key={m.id} className="tree lvl2" open={m.done > 0}>
                  <summary><span>{m.title}</span>{progress(m)}</summary>
                  {m.subjects.every((s) => !s.total) && <p className="muted small tree-empty">Topics are being prepared.</p>}
                  {m.subjects.filter((s) => s.total > 0).map((s) => { const st = subjectStyle(s.title); return (
                    <details key={s.id} className="tree lvl3">
                      <summary><span title={s.title === "Minors" ? MINORS_HINT : undefined}><i className="dot" style={{ background: st.color }} />{s.title}</span>{progress(s, st.color)}</summary>
                      {cat.topics.filter((t) => t.subject_id === s.id).map((t) => { const a = acc.get(t.id); return (
                        <Link key={t.id} href={`/topic/${t.id}`} className="tree-topic">
                          <span>{t.title}</span><span className="muted small">{a ? `${a.right} of ${a.total} right` : ""}</span><StatePill state={topicState(cat, rows, t.id)} />
                        </Link>); })}
                    </details>); })}
                </details>))}
            </details>))}
        </section>

        {tiles.length > 0 && (
          <div>
            <section className="card" aria-label="Today"><h2>Today</h2><p className="muted" style={{ margin: "4px 0 0" }}>{did.length ? `${did.join(", ")}.` : "Nothing yet today."}</p></section>
            <section className="card" aria-label="Weak topics">
              <h2>Topics to go over again</h2>
              {viewer.plan === "free" ? <p style={{ margin: "12px 0 0" }}><LockedLink label="On paid plans" /></p>
                : stats.weak.length === 0 ? <p className="muted" style={{ margin: "4px 0 0" }}>None so far. A topic appears here after {WEAK_MIN_QUESTIONS} questions if under {WEAK_BELOW_PCT}% are right.</p>
                : <ul className="facts">{stats.weak.slice(0, 8).map((w) => <li key={w.topicId}><Link href={`/topic/${w.topicId}`}><b>{topicTitle(w.topicId)}</b></Link><span className="muted">{w.right} of {w.total} right</span></li>)}</ul>}
              {viewer.plan !== "free" && stats.wrong > 0 && <Link className="btn-link ghost block" style={{ marginTop: 16 }} href="/qbank/review">Questions I got wrong</Link>}
            </section>
          </div>)}
      </div>
    </>
  );
}

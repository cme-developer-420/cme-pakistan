import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Bar, LockedLink, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";
import { WEAK_BELOW_PCT, WEAK_MIN_QUESTIONS, attemptStats, getProgressRows, getStreak, getTodayActivity, topicState, trackerTree } from "@/lib/student/progress";

export default async function Analytics() {
  const viewer = await requireViewer();
  const [cat, rows, today, streak] = await Promise.all([getCatalog(), getProgressRows(), getTodayActivity(), getStreak()]);
  const stats = attemptStats(rows);
  const tree = trackerTree(cat, rows);
  const topicTitle = (id: string) => cat.topics.find((t) => t.id === id)?.title ?? "Topic";
  const acc = new Map(stats.topics.map((t) => [t.topicId, t]));
  const tiles = [
    { label: "Syllabus done", value: `${tree.total.pct}%`, sub: `${tree.total.done} of ${tree.total.total} topics` },
    { label: "MCQs answered", value: stats.attempts, sub: `${stats.distinct} different questions` },
    { label: "Accuracy", value: `${stats.accuracy}%`, sub: `${stats.correct} right · ${stats.wrong} wrong` },
    { label: "Study streak", value: `${streak.current} ${streak.current === 1 ? "day" : "days"}`, sub: `Best: ${streak.best}` },
  ];
  return (
    <>
      <h1 className="page-title">Analytics</h1>
      <p className="lede">Your syllabus tracker and basic progress. Topic done = its notes and its MCQs are both done.</p>
      <div className="result-grid">{tiles.map((t) => <div key={t.label} className="card stat"><span>{t.label}</span><b>{t.value}</b><span className="small">{t.sub}</span></div>)}</div>

      <div className="grid-topic" style={{ marginTop: 22 }}>
        <section className="card" aria-label="Syllabus tracker">
          <h2>Syllabus tracker</h2>
          {tree.blocks.map((b) => (
            <details key={b.id} className="tree" open={b.total > 0}>
              <summary><span>{b.title}</span><span className="tree-bar"><Bar pct={b.pct} /></span><b>{b.pct}%</b></summary>
              {b.modules.map((m) => (
                <details key={m.id} className="tree lvl2">
                  <summary><span>{m.title}</span><span className="tree-bar"><Bar pct={m.pct} /></span><b>{m.pct}%</b></summary>
                  {m.subjects.map((s) => { const st = subjectStyle(s.title); const ts = cat.topics.filter((t) => t.subject_id === s.id); return (
                    <details key={s.id} className="tree lvl3">
                      <summary><span><i className="dot" style={{ background: st.color }} />{s.title}</span><span className="tree-bar"><Bar pct={s.pct} color={st.color} /></span><b>{s.total ? `${s.pct}%` : "—"}</b></summary>
                      {ts.length === 0 ? <p className="muted small tree-empty">Topics coming soon</p> : ts.map((t) => { const state = topicState(cat, rows, t.id), a = acc.get(t.id); return (
                        <Link key={t.id} href={`/topic/${t.id}`} className="tree-topic">
                          <span>{t.title}</span>
                          <span className="muted small">{a ? `${a.right}/${a.total} right` : ""}</span>
                          <span className={`status-pill ${state === "done" ? "pill-done" : state === "in_progress" ? "pill-prog" : "pill-new"}`}>{state === "done" ? "Done" : state === "in_progress" ? "In progress" : "Not started"}</span>
                        </Link>); })}
                    </details>); })}
                </details>))}
            </details>))}
        </section>

        <div>
          <section className="card" aria-label="Today">
            <h2>Today</h2>
            <div className="row"><span><Icon name="list" size={16} /> MCQs answered</span><b>{today.mcqs_answered}</b></div>
            <div className="row"><span><Icon name="book" size={16} /> Notes opened</span><b>{today.notes_opened}</b></div>
            <div className="row"><span><Icon name="check" size={16} /> Notes marked done</span><b>{today.notes_done}</b></div>
          </section>
          <section className="card" aria-label="Weak topics">
            <h2>Weak topics</h2>
            <p className="muted small" style={{ margin: "4px 0 10px" }}>Topics where you tried at least {WEAK_MIN_QUESTIONS} questions and got under {WEAK_BELOW_PCT}% of attempts right.</p>
            {viewer.plan === "free" ? <LockedLink label="Weak topics — paid plans" />
              : stats.weak.length === 0 ? <p className="muted">None yet. Keep practising.</p>
              : <ul className="list">{stats.weak.slice(0, 8).map((w) => (
                  <li key={w.topicId}><Link href={`/topic/${w.topicId}`} className="row-link" style={{ border: "1px solid var(--border)" }}><span><b>{topicTitle(w.topicId)}</b><br /><span className="muted small">{w.right} of {w.total} attempts right</span></span><b className="status-err">{w.pct}%</b></Link></li>))}</ul>}
            {viewer.plan !== "free" && stats.wrong > 0 && <Link className="btn-link ghost block" style={{ marginTop: 12 }} href="/qbank/review">Review questions I got wrong</Link>}
          </section>
        </div>
      </div>
    </>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Bar, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, subjectTotals } from "@/lib/student/catalog";
import { getProgressRows, getStreak, rollup, trackerTree } from "@/lib/student/progress";
import { pktDate } from "@/lib/time";

const WK = ["S", "M", "T", "W", "T", "F", "S"];

export default async function Dashboard() {
  const viewer = await requireViewer();
  const sb = await createClient();
  const [cat, rows, streak, last, firstOpen] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(),
    sb.from("attempts").select("topic_id").order("created_at", { ascending: false }).limit(1),
    viewer.plan === "free" ? sb.from("mcqs").select("topic_id").limit(1) : Promise.resolve({ data: null }), // RLS: free sees only preview MCQs
  ]);
  const tree = trackerTree(cat, rows);
  const ordered = cat.blocks.flatMap((b) => cat.modules.filter((m) => m.block_id === b.id).flatMap((m) => cat.subjects.filter((x) => x.module_id === m.id).flatMap((x) => cat.topics.filter((t) => t.subject_id === x.id))));
  const topicWithContent = cat.topics.find((t) => t.id === firstOpen.data?.[0]?.topic_id)
    ?? ordered.find((t) => { const c = cat.countOf(t.id); return c.mcqs + c.lectures + c.textbooks > 0; });
  const cont = cat.topics.find((t) => t.id === last.data?.[0]?.topic_id) ?? topicWithContent;
  const contSubject = cont && cat.subjects.find((s) => s.id === cont.subject_id)!;
  const contModule = contSubject ? cat.modules.find((m) => m.id === contSubject.module_id)! : cat.modules[0];
  const contBlock = contModule && cat.blocks.find((b) => b.id === contModule.block_id)!;
  const counts = cont ? cat.countOf(cont.id) : null;
  const tried = cont ? rows.get(cont.id)?.mcqs_attempted ?? 0 : 0;
  const topicPct = counts?.mcqs ? Math.min(100, Math.round((tried / counts.mcqs) * 100)) : 0;
  const today = pktDate();
  const moduleSubjects = contModule ? cat.subjects.filter((s) => s.module_id === contModule.id) : [];
  const dateLabel = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <p className="eyebrow">{dateLabel}</p>
      <h1 className="page-title">Assalam-o-Alaikum, {viewer.name.split(" ")[0]}</h1>
      <p className="lede">{viewer.plan === "free" ? "You are on the free preview: 10 MCQs and 2 notes, with everything else visible but locked." : "Here is your study progress for today."}</p>

      <div className="grid-dash">
        <section className="hero" aria-label="Continue studying">
          <svg className="hero-ecg" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 40h150l10-10 8 10h40l12-36 14 52 10-16h80l10-8 8 8h120l12-30 12 44 10-14h104" fill="none" stroke="#fff" strokeWidth="2" />
          </svg>
          <div className="hero-row">
            <div style={{ position: "relative", minWidth: 0 }}>
              <span className="pill">{last.data?.length ? "Continue studying" : "Start here"}</span>
              {cont ? (<>
                <h2>{cont.title}</h2>
                <p className="path">{contBlock.title} › {contModule.title} › {contSubject!.title}</p>
                <div className="hero-meta">
                  {counts!.mcqs > 0 && <span><Icon name="list" size={16} /> {counts!.mcqs} MCQs</span>}
                  {counts!.lectures + counts!.textbooks > 0 && <span><Icon name="book" size={16} /> {counts!.lectures + counts!.textbooks} notes</span>}
                </div>
                <div className="hero-actions">
                  <Link href={`/topic/${cont.id}`} className="btn">{last.data?.length ? "Resume topic" : "Open topic"} <Icon name="arrow" size={18} /></Link>
                  <Link href="/browse" className="link-light">View curriculum <Icon name="arrow" size={16} /></Link>
                </div>
                {counts!.mcqs > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 26, maxWidth: 420 }}>
                    <div className="bar" style={{ flex: 1, background: "rgba(255,255,255,.22)" }}><i style={{ width: `${topicPct}%`, background: "#fff" }} /></div>
                    <span style={{ fontSize: 14, color: "var(--on-navy)", whiteSpace: "nowrap" }}>{tried} of {counts!.mcqs} MCQs tried</span>
                  </div>)}
              </>) : (<>
                <h2>Content is coming soon</h2>
                <p className="path">The team is adding topics. Check back shortly.</p>
                <div className="hero-actions"><Link href="/browse" className="btn">View curriculum <Icon name="arrow" size={18} /></Link></div>
              </>)}
            </div>
            <div className="hero-side">
              <div className="ring" style={{ ["--p" as string]: `${tree.total.pct}%` }} role="img" aria-label={`Syllabus progress ${tree.total.pct}%`}>
                <div><span><strong>{tree.total.pct}%</strong><small>Syllabus progress</small></span></div>
              </div>
              <div>{tree.total.done} of {tree.total.total} topics done<br /><Link href="/analytics">See breakdown</Link></div>
            </div>
          </div>
        </section>

        <div className="side">
          <section className="card" aria-label="Study streak">
            <div className="row" style={{ margin: 0, alignItems: "center" }}><h2>Study streak</h2><span className="head-icon"><Icon name="flame" size={20} /></span></div>
            <div className="week">
              {streak.week.map((d) => (
                <span key={d.day} className={`day${d.active ? " on" : ""}${d.day === today ? " today" : ""}`} title={d.day}>
                  <i>{d.active ? <Icon name="check" size={16} /> : null}</i>{d.day === today ? "Today" : WK[new Date(d.day + "T00:00:00Z").getUTCDay()]}
                </span>))}
            </div>
            <p style={{ margin: 0 }}><b>{streak.current}-day streak.</b> <span className="muted">Best: {streak.best} {streak.best === 1 ? "day" : "days"}</span></p>
          </section>
          <section className="card" aria-label="Syllabus tracker">
            <div className="row" style={{ margin: 0 }}><h2>Syllabus tracker</h2><Link href="/analytics" className="link">Details</Link></div>
            {tree.blocks.map((b) => (<div key={b.id}><div className="row"><span>{b.title}</span><b>{b.pct}%</b></div><Bar pct={b.pct} /></div>))}
          </section>
        </div>
      </div>

      {contModule && moduleSubjects.length > 0 && (<>
        <div className="sec-head"><h2>Browse by subject <span className="muted" style={{ fontWeight: 500, fontSize: 15 }}>· {contBlock.title} › {contModule.title}</span></h2><Link href="/browse">All blocks</Link></div>
        <div className="grid-subjects">
          {moduleSubjects.map((s) => {
            const st = subjectStyle(s.title), tot = subjectTotals(cat, s.id);
            const r = rollup(cat, rows, cat.topics.filter((t) => t.subject_id === s.id).map((t) => t.id));
            return (
              <Link key={s.id} href={`/browse/${contBlock.id}?module=${contModule.id}&subject=${s.id}`} className="card sub-card">
                <span className="sub-icon" style={{ background: st.tint, color: st.color }}><Icon name={st.icon} /></span>
                <h3>{s.title}</h3>
                <p className="meta">{tot.topics ? `${r.done} of ${tot.topics} topics done · ${tot.mcqs} MCQs` : "Topics coming soon"}</p>
                <div className="bar-row"><Bar pct={r.pct} color={st.color} /><b>{r.pct}%</b></div>
              </Link>);
          })}
        </div>
      </>)}
    </>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Bar } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";
import { getProgressRows, getStreak, trackerTree } from "@/lib/student/progress";

export default async function Dashboard() {
  const viewer = await requireViewer();
  const sb = await createClient();
  const [cat, rows, streak, last] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(),
    sb.from("attempts").select("topic_id").order("created_at", { ascending: false }).limit(1),
  ]);
  const tree = trackerTree(cat, rows);
  const topicWithContent = cat.topics.find((t) => { const c = cat.countOf(t.id); return c.mcqs + c.lectures + c.textbooks > 0; });
  const cont = cat.topics.find((t) => t.id === last.data?.[0]?.topic_id) ?? topicWithContent;
  const path = (topicId: string) => { const t = cat.topics.find((x) => x.id === topicId)!; const s = cat.subjects.find((x) => x.id === t.subject_id)!; const m = cat.modules.find((x) => x.id === s.module_id)!; const b = cat.blocks.find((x) => x.id === m.block_id)!; return `${b.title} › ${m.title} › ${s.title}`; };
  const wk = ["S", "M", "T", "W", "T", "F", "S"];
  return (
    <>
      <h1 style={{ fontSize: 34, margin: "4px 0" }}>Assalam-o-Alaikum, {viewer.name.split(" ")[0]}</h1>
      <p className="muted">Here is your study progress.{viewer.plan === "free" && " You are on the free preview."}</p>
      <div className="grid-dash">
        <section className="hero" aria-label="Continue studying">
          <div className="hero-row">
            <div>
              <span className="pill">Continue studying</span>
              {cont ? (<>
                <h2 style={{ fontSize: 28, margin: "14px 0 6px" }}>{cont.title}</h2>
                <p style={{ margin: "0 0 18px", color: "var(--on-navy)" }}>{path(cont.id)}</p>
                <Link href={`/topic/${cont.id}`} className="btn">Open topic <Icon name="arrow" size={18} /></Link>
              </>) : (<>
                <h2 style={{ fontSize: 28, margin: "14px 0 6px" }}>Content is coming soon</h2>
                <p style={{ margin: "0 0 18px", color: "var(--on-navy)" }}>The team is adding topics. Check back shortly.</p>
              </>)}
              <p style={{ marginTop: 14 }}><Link href="/browse" style={{ textDecoration: "underline", fontWeight: 600 }}>View curriculum →</Link></p>
            </div>
            <div className="ring" style={{ ["--p" as string]: `${tree.total.pct}%` }} aria-label={`${tree.total.pct}% of topics done`}>
              <div><span>{tree.total.pct}%<small style={{ display: "block", fontSize: 11, fontWeight: 600 }}>{tree.total.done} of {tree.total.total} topics</small></span></div>
            </div>
          </div>
        </section>
        <div style={{ display: "grid", gap: 24 }}>
          <section className="card" aria-label="Study streak">
            <div className="row" style={{ margin: 0 }}><h2 style={{ fontSize: 20 }}>Study streak</h2><Icon name="flame" /></div>
            <div className="week">{streak.week.map((d) => <span key={d.day} className={d.active ? "on" : ""} title={d.day}>{wk[new Date(d.day + "T00:00:00Z").getUTCDay()]}</span>)}</div>
            <p style={{ margin: 0 }}><b>{streak.current}-day streak.</b> <span className="muted">Best: {streak.best} days</span></p>
          </section>
          <section className="card" aria-label="Syllabus tracker">
            <div className="row" style={{ margin: 0 }}><h2 style={{ fontSize: 20 }}>Syllabus tracker</h2><Link href="/analytics" style={{ color: "var(--navy-700)", fontWeight: 700 }}>Details</Link></div>
            {tree.blocks.map((b) => (<div key={b.id}><div className="row"><span>{b.title}</span><b>{b.pct}%</b></div><Bar pct={b.pct} /></div>))}
          </section>
        </div>
      </div>
      <div className="row" style={{ marginTop: 32 }}><h2 style={{ fontSize: 22 }}>Browse the curriculum</h2><Link href="/browse" style={{ color: "var(--navy-700)", fontWeight: 700 }}>All blocks</Link></div>
      <div className="grid-subjects">
        {tree.blocks.map((b) => (
          <Link key={b.id} href={`/browse/${b.id}`} className="card sub-card">
            <h3 style={{ fontSize: 20 }}>{b.title}</h3>
            <p className="muted" style={{ margin: "4px 0 12px" }}>{b.modules.map((m) => m.title).join(" · ")}</p>
            <Bar pct={b.pct} />
          </Link>
        ))}
      </div>
    </>
  );
}

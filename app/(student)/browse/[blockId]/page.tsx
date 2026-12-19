import Link from "next/link";
import { notFound } from "next/navigation";
import { Bar, LockedLink, subjectStyle } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog, subjectTotals } from "@/lib/student/catalog";
import { getProgressRows, topicState, trackerTree } from "@/lib/student/progress";

export default async function BlockPage({ params, searchParams }: { params: Promise<{ blockId: string }>; searchParams: Promise<{ module?: string; subject?: string }> }) {
  const { blockId } = await params; const sp = await searchParams;
  const [viewer, cat, rows] = await Promise.all([requireViewer(), getCatalog(), getProgressRows()]);
  const block = cat.blocks.find((b) => b.id === blockId);
  if (!block) notFound();
  const tree = trackerTree(cat, rows).blocks.find((b) => b.id === blockId)!;
  const mod = tree.modules.find((m) => m.id === sp.module) ?? tree.modules[0];
  const subject = mod?.subjects.find((s) => s.id === sp.subject);
  const topics = subject ? cat.topics.filter((t) => t.subject_id === subject.id) : [];
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/browse">Curriculum</Link><span className="sep">›</span><b>{block.title}</b></nav>
      <h1 className="page-title">{block.title}</h1>
      <nav className="tabs" aria-label="Modules" style={{ marginTop: 12 }}>
        {tree.modules.map((m) => <Link key={m.id} href={`/browse/${blockId}?module=${m.id}`} aria-current={m.id === mod?.id ? "page" : undefined}>{m.title}</Link>)}
      </nav>
      {!mod && <div className="card empty">No modules here yet.</div>}
      {mod && (<>
        <div className="grid-subjects">
          {mod.subjects.map((s) => {
            const st = subjectStyle(s.title), tot = subjectTotals(cat, s.id), on = s.id === subject?.id;
            return (
              <Link key={s.id} href={`/browse/${blockId}?module=${mod.id}&subject=${s.id}`} className="card sub-card" aria-current={on ? "true" : undefined} style={on ? { borderColor: st.color, boxShadow: `0 0 0 2px ${st.color}` } : undefined}>
                <span className="sub-icon" style={{ background: st.tint, color: st.color }}><Icon name={st.icon} /></span>
                <h3>{s.title}</h3>
                <p className="meta">{s.total ? `${s.done} of ${s.total} topics done · ${tot.mcqs} MCQs` : "Topics coming soon"}</p>
                <div className="bar-row"><Bar pct={s.pct} color={st.color} /><b>{s.pct}%</b></div>
              </Link>
            );
          })}
        </div>
        {subject && (
          <section className="card" style={{ marginTop: 22 }}>
            <h2 style={{ fontSize: 20, marginBottom: 10 }}>{subject.title} · {mod.title}</h2>
            {topics.length === 0 ? <div className="empty">Topics are coming soon.</div> : (
              <ul className="list">
                {topics.map((t) => {
                  const c = cat.countOf(t.id), s = topicState(cat, rows, t.id);
                  return (
                    <li key={t.id}><Link href={`/topic/${t.id}`} className="row-link" style={{ border: "1px solid var(--border)" }}>
                      <span><b>{t.title}</b><br /><span className="muted small">{c.mcqs} MCQs · {c.lectures + c.textbooks} notes</span></span>
                      <span className="inline-form"><span className={`status-pill ${s === "done" ? "pill-done" : s === "in_progress" ? "pill-prog" : "pill-new"}`}>{s === "done" ? "Done" : s === "in_progress" ? "In progress" : "Not started"}</span><Icon name="chev" size={18} /></span>
                    </Link></li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
        {!subject && <p className="muted" style={{ marginTop: 16 }}>Pick a subject to see its topics.{viewer.plan === "free" && <> <LockedLink label="Full access with a plan" /></>}</p>}
      </>)}
    </>
  );
}

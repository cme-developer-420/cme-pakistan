import Link from "next/link";
import { Icon } from "@/components/Icon";
import { LockedLink, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";

export default async function QBank({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  const viewer = await requireViewer();
  const sp = await searchParams;
  const cat = await getCatalog();
  const mcqsOf = (subjectId: string) => cat.topics.filter((t) => t.subject_id === subjectId).reduce((a, t) => a + cat.countOf(t.id).mcqs, 0);
  return (
    <>
      <div className="page-head"><div><h1>MCQ Bank</h1><p className="muted">Pick a module or subject. <b>Tutor</b> shows the explanation after each answer; <b>Practice</b> shows answers at the end.</p></div>
        <Link className="btn-link ghost" href="/qbank/review"><Icon name="x" size={18} /> Questions I got wrong</Link></div>
      {viewer.plan === "free" && <p className="notice" style={{ marginBottom: 16 }}>You are on the free preview: 10 MCQs are open. <LockedLink label="Full bank — see plans" /></p>}
      {sp.empty && <p className="notice info" style={{ marginBottom: 16 }}>There are no questions you can open here yet.</p>}
      {cat.blocks.length === 0 && <div className="card empty">The question bank is being set up.</div>}
      {cat.blocks.map((b) => (
        <section key={b.id}>
          <div className="sec-head" style={{ marginTop: 22 }}><h2>{b.title}</h2></div>
          <div className="grid-subjects" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
            {cat.modules.filter((m) => m.block_id === b.id).map((m) => {
              const subs = cat.subjects.filter((s) => s.module_id === m.id);
              const total = subs.reduce((a, s) => a + mcqsOf(s.id), 0);
              return (
                <div key={m.id} className="card" style={{ padding: 18 }}>
                  <div className="row" style={{ margin: "0 0 10px", alignItems: "center" }}>
                    <div><h3 style={{ fontSize: 18 }}>{m.title}</h3><span className="muted small">{total ? `${total} MCQs` : "Coming soon"}</span></div>
                    {total > 0 && <span className="inline-form"><Link className="btn-ghost" style={{ minHeight: 38 }} href={`/qbank/start?module=${m.id}&mode=tutor`}>Tutor</Link><Link className="btn-ghost" style={{ minHeight: 38 }} href={`/qbank/start?module=${m.id}&mode=practice`}>Practice</Link></span>}
                  </div>
                  {subs.map((s) => {
                    const n = mcqsOf(s.id), st = subjectStyle(s.title);
                    return (
                      <div key={s.id} className="row-link" style={{ borderTop: "1px solid var(--border)", borderRadius: 0, padding: "8px 2px", minHeight: 52 }}>
                        <span className="t"><span className="icon-tile sm" style={{ background: st.tint, color: st.color, width: 34, height: 34 }}><Icon name={st.icon} size={17} /></span><span><b style={{ fontSize: 15 }}>{s.title}</b><br /><span className="muted small">{n} MCQs</span></span></span>
                        {n > 0 ? <span className="inline-form" style={{ gap: 10 }}><Link className="link" href={`/qbank/start?subject=${s.id}&mode=tutor`}>Tutor</Link><Link className="link" href={`/qbank/start?subject=${s.id}&mode=practice`}>Practice</Link></span> : <span className="muted small">Soon</span>}
                      </div>);
                  })}
                </div>);
            })}
          </div>
        </section>))}
    </>
  );
}

import Link from "next/link";
import { LockedLink } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";

export default async function QBank({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  const viewer = await requireViewer();
  const sp = await searchParams;
  const cat = await getCatalog();
  return (
    <>
      <h1>MCQ Bank</h1>
      <p className="muted">Block → Module → Subject → Topic. Choose Tutor (explanation after each answer) or Practice (answers at the end).</p>
      {viewer.plan === "free" && <p className="notice">You are on the free preview: 10 MCQs are open. <LockedLink label="Full bank — see plans" /></p>}
      {sp.empty && <p className="notice">There are no questions you can open here yet.</p>}
      <div className="stack" style={{ marginTop: 16 }}>
        {cat.blocks.map((b) => (
          <section key={b.id} className="card"><h2 style={{ fontSize: 22 }}>{b.title}</h2>
            {cat.modules.filter((m) => m.block_id === b.id).map((m) => (
              <div key={m.id} style={{ marginTop: 14 }}>
                <div className="row" style={{ margin: 0 }}><h3 style={{ fontSize: 18 }}>{m.title}</h3>
                  <span className="inline-form"><Link className="btn-ghost" href={`/qbank/start?module=${m.id}&mode=tutor`}>Tutor</Link><Link className="btn-ghost" href={`/qbank/start?module=${m.id}&mode=practice`}>Practice</Link></span></div>
                <ul className="list">
                  {cat.subjects.filter((s) => s.module_id === m.id).map((s) => {
                    const ts = cat.topics.filter((t) => t.subject_id === s.id);
                    const n = ts.reduce((a, t) => a + cat.countOf(t.id).mcqs, 0);
                    return (<li key={s.id} className="row-link"><span><b>{s.title}</b> <span className="muted">· {n} MCQs</span></span>
                      {n > 0 ? <span className="inline-form"><Link className="btn-ghost" href={`/qbank/start?subject=${s.id}&mode=tutor`}>Tutor</Link><Link className="btn-ghost" href={`/qbank/start?subject=${s.id}&mode=practice`}>Practice</Link></span> : <span className="muted">Coming soon</span>}</li>);
                  })}
                </ul>
              </div>))}
          </section>))}
        {cat.blocks.length === 0 && <div className="card empty">The question bank is being set up.</div>}
        <section className="card"><h2 style={{ fontSize: 20 }}>Review</h2><p><Link className="btn-link ghost" href="/qbank/review">Questions I got wrong</Link></p></section>
      </div>
    </>
  );
}

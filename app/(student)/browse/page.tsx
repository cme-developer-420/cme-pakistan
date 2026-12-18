import Link from "next/link";
import { Bar } from "@/components/ui";
import { getCatalog } from "@/lib/student/catalog";
import { getProgressRows, trackerTree } from "@/lib/student/progress";

export default async function Browse() {
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const tree = trackerTree(cat, rows);
  return (
    <>
      <h1>Curriculum</h1>
      <p className="muted">1st Year MBBS · Blocks and modules</p>
      {tree.blocks.length === 0 && <div className="card empty">The curriculum is being set up.</div>}
      <div className="stack" style={{ marginTop: 16 }}>
        {tree.blocks.map((b) => (
          <section key={b.id} className="card">
            <div className="row" style={{ margin: 0 }}><h2 style={{ fontSize: 22 }}><Link href={`/browse/${b.id}`}>{b.title}</Link></h2><b>{b.pct}%</b></div>
            <Bar pct={b.pct} />
            <ul className="list" style={{ marginTop: 12 }}>
              {b.modules.map((m) => <li key={m.id} className="row-link"><Link href={`/browse/${b.id}?module=${m.id}`}><b>{m.title}</b></Link><span className="muted">{m.done} of {m.total} topics</span></li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Bar } from "@/components/ui";
import { getCatalog } from "@/lib/student/catalog";
import { getProgressRows, trackerTree } from "@/lib/student/progress";

export default async function Browse() {
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const tree = trackerTree(cat, rows);
  return (
    <>
      <h1 className="page-title">Curriculum</h1>
      <p className="lede">1st Year MBBS · Block → Module → Subject → Topic</p>
      {tree.blocks.length === 0 && <div className="card empty">The curriculum is being set up.</div>}
      <div className="grid-subjects">
        {tree.blocks.map((b) => (
          <section key={b.id} className="card" style={{ display: "grid", gap: 4, alignContent: "start" }}>
            <Link href={`/browse/${b.id}`} className="row" style={{ margin: 0, alignItems: "center" }}><h2 style={{ fontSize: 22 }}>{b.title}</h2><span className="muted small">{b.done} of {b.total} topics</span></Link>
            <div className="bar-row" style={{ display: "flex", alignItems: "center", gap: 12, margin: "6px 0 10px" }}><div style={{ flex: 1 }}><Bar pct={b.pct} /></div><b className="small">{b.pct}%</b></div>
            {b.modules.map((m) => (
              <Link key={m.id} href={`/browse/${b.id}?module=${m.id}`} className="row-link" style={{ borderTop: "1px solid var(--border)", borderRadius: 0, padding: "10px 2px" }}>
                <span className="t"><span className="icon-tile sm" style={{ background: "var(--teal-50)", color: "var(--teal-600)" }}><Icon name="layers" size={18} /></span><span><b>{m.title}</b><br /><span className="muted small">{m.total ? `${m.done} of ${m.total} topics done` : "Topics coming soon"}</span></span></span>
                <Icon name="chev" size={18} />
              </Link>))}
          </section>
        ))}
      </div>
    </>
  );
}

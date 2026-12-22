import { ModuleCards } from "@/components/ModuleCards";
import { getCatalog } from "@/lib/student/catalog";
import { getProgressRows, trackerTree } from "@/lib/student/progress";

export default async function Browse() {
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const tree = trackerTree(cat, rows);
  return (
    <>
      <h1>Curriculum</h1>
      <p className="lede">1st Year MBBS. Every module has the same six subjects, each split into topics with their own notes and MCQs.</p>
      {tree.blocks.map((b) => (
        <section key={b.id} aria-label={b.title}>
          <div className="sec-head" style={{ marginTop: 32 }}><h2>{b.title}</h2>{b.done > 0 && <span className="muted small">{b.done} of {b.total} topics done</span>}</div>
          <ModuleCards cat={cat} tree={tree} blockId={b.id} />
        </section>))}
    </>
  );
}

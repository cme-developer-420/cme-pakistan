import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Bar, Empty } from "@/components/ui";
import { getCatalog, plural } from "@/lib/student/catalog";
import { getProgressRows, trackerTree } from "@/lib/student/progress";

export default async function Browse() {
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const tree = trackerTree(cat, rows);
  return (
    <>
      <h1>Curriculum</h1>
      <p className="lede">1st Year MBBS. Every module has the same six subjects, and each subject is split into topics.</p>
      {tree.blocks.length === 0 && <Empty icon="layers" title="The curriculum is being set up" />}
      {tree.blocks.map((b) => (
        <section key={b.id} className="contents" aria-label={b.title}>
          <h3>{b.title}{b.done > 0 && <small>{b.done} of {b.total} topics done</small>}</h3>
          {b.modules.map((m) => (
            <Link key={m.id} href={`/browse/${b.id}?module=${m.id}`} className="contents-row">
              <span className="grow"><b>{m.title}</b><small>{m.total ? plural(m.total, "topic") : "Topics are being prepared"}</small></span>
              {m.done > 0 && <span className="contents-bar"><Bar pct={m.pct} /><small>{m.done} of {m.total} done</small></span>}
              <Icon name="chev" size={17} />
            </Link>))}
        </section>
      ))}
    </>
  );
}

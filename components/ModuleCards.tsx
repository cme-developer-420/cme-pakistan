import Link from "next/link";
import { countLine, plural, type Catalog } from "@/lib/student/catalog";
import type { trackerTree } from "@/lib/student/progress";
import { Plate } from "./Plate";
import { Bar } from "./ui";

/** The five modules of the year with their plates. Counts and progress appear as they become true. */
export function ModuleCards({ cat, tree, blockId }: { cat: Catalog; tree: ReturnType<typeof trackerTree>; blockId?: string }) {
  return (
    <div className={`modules${blockId ? " of-block" : ""}`}>
      {tree.blocks.filter((b) => !blockId || b.id === blockId).flatMap((b) => b.modules.map((m) => {
        const ids = new Set(m.subjects.map((s) => s.id));
        const sum = cat.topics.filter((t) => ids.has(t.subject_id)).reduce((a, t) => { const c = cat.countOf(t.id); return { mcqs: a.mcqs + c.mcqs, notes: a.notes + c.notes }; }, { mcqs: 0, notes: 0 });
        return (
          <Link key={m.id} href={`/browse/${b.id}?module=${m.id}`} className="module">
            <div className="module-art"><Plate of={m.title} /></div>
            <div>
              {!blockId && <small>{b.title}</small>}<b>{m.title}</b>
              <small>{[plural(m.subjects.length, "subject"), m.total > 0 && plural(m.total, "topic"), countLine(sum)].filter(Boolean).join(", ")}</small>
              {m.done > 0 && <><Bar pct={m.pct} /><small>{m.done} of {m.total} topics done</small></>}
            </div>
          </Link>);
      }))}
    </div>
  );
}

import Link from "next/link";
import type { Catalog } from "@/lib/student/catalog";
import { countLine, plural, subjectTotals } from "@/lib/student/catalog";
import { rollup, type ProgressRows } from "@/lib/student/progress";
import { Icon } from "./Icon";
import { Plate } from "./Plate";
import { Bar, MINORS_HINT, subjectStyle } from "./ui";

/** Subjects of one module: plate, counts, lock and progress. `open` = topics this plan can open (null = all of them). */
export function SubjectList({ cat, rows, moduleId, open }: { cat: Catalog; rows: ProgressRows; moduleId: string; open: Set<string> | null }) {
  const mod = cat.modules.find((m) => m.id === moduleId)!;
  return (
    <div className="contents">
      {cat.subjects.filter((s) => s.module_id === moduleId).map((s) => {
        const st = subjectStyle(s.title), ids = cat.topics.filter((t) => t.subject_id === s.id).map((t) => t.id);
        const tot = subjectTotals(cat, s.id), r = rollup(cat, rows, ids);
        const meta = [tot.topics > 0 && plural(tot.topics, "topic"), countLine(tot)].filter(Boolean).join(", ");
        return (
          <Link key={s.id} href={`/browse/${mod.block_id}?module=${mod.id}&subject=${s.id}`} className="contents-row">
            <span className="art" style={{ ["--tint" as string]: st.tint, ["--spine" as string]: st.color }}><Plate of={s.title} /></span>
            <span className="grow"><b>{s.title}</b><small>{meta || (s.title === "Minors" && MINORS_HINT)}</small></span>
            {r.done > 0 && <span className="contents-bar"><Bar pct={r.pct} /><small>{r.done} of {r.total} done</small></span>}
            {open && !ids.some((id) => open.has(id)) ? <span className="lock" title="Part of the paid plans"><Icon name="lock" size={16} /><span className="sr-only">Part of the paid plans</span></span> : <Icon name="chev" size={17} />}
          </Link>);
      })}
    </div>
  );
}

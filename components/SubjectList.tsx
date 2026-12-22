import Link from "next/link";
import type { Catalog } from "@/lib/student/catalog";
import { countLine, plural, subjectTotals } from "@/lib/student/catalog";
import { rollup, type ProgressRows } from "@/lib/student/progress";
import { Icon } from "./Icon";
import { Bar, MINORS_HINT, listWords, subjectStyle } from "./ui";

/** Subjects of one module as a contents list. Subjects without topics share one closing line; progress shows only once it exists. */
export function SubjectList({ cat, rows, moduleId, activeId }: { cat: Catalog; rows: ProgressRows; moduleId: string; activeId?: string }) {
  const mod = cat.modules.find((m) => m.id === moduleId)!;
  const subjects = cat.subjects.filter((s) => s.module_id === moduleId).map((s) => ({ ...s, tot: subjectTotals(cat, s.id), r: rollup(cat, rows, cat.topics.filter((t) => t.subject_id === s.id).map((t) => t.id)) }));
  const ready = subjects.filter((s) => s.tot.topics > 0), later = subjects.filter((s) => s.tot.topics === 0);
  return (
    <div className="contents">
      {ready.map((s) => {
        const st = subjectStyle(s.title);
        return (
          <Link key={s.id} href={`/browse/${mod.block_id}?module=${mod.id}&subject=${s.id}`} className="contents-row" style={{ ["--spine" as string]: st.color }} aria-current={s.id === activeId ? "true" : undefined}>
            <Icon name={st.icon} size={20} />
            <span className="grow"><b>{s.title}</b>{s.title === "Minors" && <small>{MINORS_HINT}</small>}<small>{[plural(s.tot.topics, "topic"), countLine(s.tot)].filter(Boolean).join(", ")}</small></span>
            {s.r.done > 0 && <span className="contents-bar"><Bar pct={s.r.pct} color={st.color} /><small>{s.r.done} of {s.r.total} done</small></span>}
            <Icon name="chev" size={17} />
          </Link>);
      })}
      {later.length > 0 && <p className="contents-later">{ready.length ? `Still being prepared: ${listWords(later.map((s) => s.title))}.` : `${mod.title} covers ${listWords(later.map((s) => s.title))}. Topics are being prepared.`}{later.some((s) => s.title === "Minors") && ` Minors are ${MINORS_HINT.charAt(0).toLowerCase() + MINORS_HINT.slice(1)}.`}</p>}
    </div>
  );
}

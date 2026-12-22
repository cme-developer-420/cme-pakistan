import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Empty, MINORS_HINT, listWords, subjectStyle } from "@/components/ui";
import { getCatalog, plural, subjectTotals } from "@/lib/student/catalog";
import { getProgressRows } from "@/lib/student/progress";

const Modes = ({ scope, name }: { scope: string; name: string }) => (
  <span className="modes">
    <Link className="btn-ghost" href={`/qbank/start?${scope}&mode=tutor`} aria-label={`${name}, Tutor mode`}>Tutor</Link>
    <Link className="btn-ghost" href={`/qbank/start?${scope}&mode=practice`} aria-label={`${name}, Practice mode`}>Practice</Link>
  </span>);

export default async function QBank({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  const sp = await searchParams;
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const modules = cat.blocks.flatMap((b) => cat.modules.filter((m) => m.block_id === b.id).map((m) => {
    const subjects = cat.subjects.filter((s) => s.module_id === m.id).map((s) => ({ ...s, n: subjectTotals(cat, s.id).mcqs }));
    return { ...m, block: b.title, subjects, total: subjects.reduce((a, s) => a + s.n, 0) };
  }));
  const ready = modules.filter((m) => m.total > 0), later = modules.filter((m) => !m.total);
  const wrong = [...rows.values()].some((r) => r.attempts_total > r.attempts_correct);
  return (
    <>
      <div className="page-head"><div><h1>MCQ Bank</h1>{ready.length > 0 && <p className="muted">Tutor explains after each answer. Practice explains everything at the end.</p>}</div>
        {wrong && <Link className="btn-link ghost" href="/qbank/review">Questions I got wrong</Link>}</div>
      {sp.empty && ready.length > 0 && <p className="notice info" style={{ marginBottom: 16 }} role="status">Those questions are not open on your plan. <Link href="/plans" className="link">See plans</Link></p>}
      {ready.length === 0 && <Empty icon="list" title="The first MCQs are being prepared" href="/browse" action="See the curriculum">Every question will explain all of its options, right and wrong. They open here by module and subject.</Empty>}
      {ready.map((m) => {
        const none = m.subjects.filter((s) => !s.n);
        return (
          <section key={m.id} className="contents" aria-label={m.title}>
            <div className="contents-row"><span className="grow"><b style={{ fontSize: 17 }}>{m.title}</b><small>{m.block}, {plural(m.total, "MCQ")}</small></span><Modes scope={`module=${m.id}`} name={m.title} /></div>
            {m.subjects.filter((s) => s.n).map((s) => { const st = subjectStyle(s.title); return (
              <div key={s.id} className="contents-row" style={{ ["--spine" as string]: st.color }}>
                <Icon name={st.icon} size={20} /><span className="grow"><b>{s.title}</b><small>{s.title === "Minors" && `${MINORS_HINT}. `}{plural(s.n, "MCQ")}</small></span><Modes scope={`subject=${s.id}`} name={`${s.title}, ${m.title}`} />
              </div>); })}
            {none.length > 0 && <p className="contents-later">Still being prepared: {listWords(none.map((s) => s.title))}.</p>}
          </section>);
      })}
      {ready.length > 0 && later.length > 0 && <p className="muted" style={{ marginTop: 20 }}>Coming next: {listWords(later.map((m) => m.title))}.</p>}
    </>
  );
}

import Link from "next/link";
import { ExampleQuestion } from "@/components/ExampleQuestion";
import { Icon } from "@/components/Icon";
import { Plate } from "@/components/Plate";
import { MINORS_HINT, subjectStyle } from "@/components/ui";
import { getCatalog, getOpenTopics, plural, subjectTotals } from "@/lib/student/catalog";
import { getProgressRows } from "@/lib/student/progress";

const Modes = ({ scope, name }: { scope: string; name: string }) => (
  <span className="modes">
    <Link className="btn-ghost" href={`/qbank/start?${scope}&mode=tutor`} aria-label={`${name}, Tutor mode`}>Tutor</Link>
    <Link className="btn-ghost" href={`/qbank/start?${scope}&mode=practice`} aria-label={`${name}, Practice mode`}>Practice</Link>
  </span>);

export default async function QBank({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  const sp = await searchParams;
  const [cat, rows, open] = await Promise.all([getCatalog(), getProgressRows(), getOpenTopics()]);
  const modules = cat.blocks.flatMap((b) => cat.modules.filter((m) => m.block_id === b.id).map((m) => {
    const subjects = cat.subjects.filter((s) => s.module_id === m.id).map((s) => ({ ...s, n: subjectTotals(cat, s.id).mcqs, open: !open || cat.topics.some((t) => t.subject_id === s.id && open.has(t.id)) }));
    return { ...m, block: b.title, subjects, total: subjects.reduce((a, s) => a + s.n, 0), open: subjects.some((s) => s.n && s.open) };
  }));
  const any = modules.some((m) => m.total > 0);
  const wrong = [...rows.values()].some((r) => r.attempts_total > r.attempts_correct);
  const lock = <span className="lock"><Icon name="lock" size={16} /><span className="sr-only">Part of the paid plans</span></span>;
  return (
    <>
      <div className="page-head"><div><h1>MCQ Bank</h1><p className="muted">Tutor explains after each answer. Practice explains everything at the end.</p></div>
        {wrong && <Link className="btn-link ghost" href="/qbank/review">Questions I got wrong</Link>}</div>
      {sp.empty && any && <p className="notice info" style={{ marginBottom: 16 }} role="status">Those questions are not open on your plan. <Link href="/plans" className="link">See plans</Link></p>}
      {!any && <ExampleQuestion />}
      <div style={{ marginTop: any ? 0 : 40 }}>
        {!any && <section className="contents" aria-label="Modules">{modules.map((m) => (
          <div key={m.id} className="contents-row bank-row">
            <span className="art"><Plate of={m.title} /></span><span><b className="mod-name">{m.title}</b><small>{m.block}</small></span>
            <span className="subj-line">{m.subjects.map((x) => <Link key={x.id} href={`/browse/${m.block_id}?module=${m.id}&subject=${x.id}`}><i style={{ background: subjectStyle(x.title).color }} />{x.title}</Link>)}</span>
          </div>))}</section>}
        {any && modules.map((m) => (
          <section key={m.id} className="contents" aria-label={m.title}>
            <div className="contents-row"><span className="grow"><b className="mod-name">{m.title}</b><small>{[m.block, m.total > 0 && plural(m.total, "MCQ")].filter(Boolean).join(", ")}</small></span>{m.open ? <Modes scope={`module=${m.id}`} name={m.title} /> : m.total > 0 && lock}</div>
            {m.total === 0
              ? <div className="contents-row subj-line">{m.subjects.map((s) => <Link key={s.id} href={`/browse/${m.block_id}?module=${m.id}&subject=${s.id}`}><i style={{ background: subjectStyle(s.title).color }} />{s.title}</Link>)}</div>
              : m.subjects.filter((s) => s.n).map((s) => { const st = subjectStyle(s.title); return (
                <div key={s.id} className="contents-row">
                  <span className="art" style={{ ["--tint" as string]: st.tint, ["--spine" as string]: st.color }}><Plate of={s.title} /></span>
                  <span className="grow"><b>{s.title}</b><small>{s.title === "Minors" && `${MINORS_HINT}. `}{plural(s.n, "MCQ")}</small></span>{s.open ? <Modes scope={`subject=${s.id}`} name={`${s.title}, ${m.title}`} /> : lock}
                </div>); })}
          </section>))}
      </div>
    </>
  );
}

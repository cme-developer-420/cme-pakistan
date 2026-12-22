import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Plate } from "@/components/Plate";
import { Bar, Crumbs, listWords, pctText, subjectStyle, type IconName } from "@/components/ui";
import { getCatalog, plural } from "@/lib/student/catalog";
import { getProgressRows } from "@/lib/student/progress";
import { blockPlate, idsIn, modulesOf, summary } from "@/lib/student/scope";

const TABS = [["overview", "Overview"], ["objectives", "Learning objectives"], ["resources", "Resources"]] as const;

/** Curriculum Explorer: list at the left (by block or by subject), what is inside the chosen one at the right. */
export default async function Browse({ searchParams }: { searchParams: Promise<{ by?: string; block?: string; subject?: string; tab?: string }> }) {
  const sp = await searchParams, bySubject = sp.by === "subject", tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "overview";
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const names = [...new Set(cat.subjects.map((s) => s.title))];
  const list = bySubject
    ? names.map((n) => ({ key: n, title: n, plate: n, tint: subjectStyle(n).tint, color: subjectStyle(n).color, text: "In every module", ids: cat.subjects.filter((s) => s.title === n).flatMap((s) => idsIn(cat, { subject: s.id })) }))
    : cat.blocks.map((b) => ({ key: b.id, title: b.title, plate: blockPlate(cat, b.id), tint: undefined, color: undefined, text: listWords(modulesOf(cat, b.id).map((m) => m.title)), ids: idsIn(cat, { block: b.id }) }));
  const cur = list.find((x) => x.key === (bySubject ? sp.subject : sp.block)) ?? list[0];
  if (!cur) return <p className="none boxed">The curriculum could not be loaded. Please open this page again.</p>;
  const s = summary(cat, rows, cur.ids), at = `/browse?${bySubject ? `by=subject&subject=${encodeURIComponent(cur.key)}` : `block=${cur.key}`}`;
  // Links into the chosen block (its modules) or subject (the modules it appears in).
  const inside = bySubject
    ? cat.subjects.filter((x) => x.title === cur.key).map((x) => { const m = cat.modules.find((q) => q.id === x.module_id)!; return { id: x.id, t: m.title, plate: m.title, d: cat.blocks.find((b) => b.id === m.block_id)!.title, href: `/browse/${m.block_id}?module=${m.id}&subject=${x.id}`, x: summary(cat, rows, idsIn(cat, { subject: x.id })) }; })
    : modulesOf(cat, cur.key).map((m) => ({ id: m.id, t: m.title, plate: m.title, d: "Six subjects", href: `/browse/${cur.key}?module=${m.id}`, x: summary(cat, rows, idsIn(cat, { module: m.id })) }));
  const goals = cat.topics.filter((t) => cur.ids.includes(t.id) && t.learning_objectives.length);
  const of = (k: string) => cat.notes.filter((n) => n.kind === k && n.topic_id && cur.ids.includes(n.topic_id)).length, q = bySubject ? "" : `&block=${cur.key}`;
  const res: [IconName, string, number, string][] = [["file", "Lecture notes", of("lecture"), `/notes?kind=lecture${q}`], ["book", "Textbook notes", of("textbook"), `/notes?kind=textbook${q}`], ["file", "Revision notes", of("revision"), `/notes?kind=revision${q}`], ["checkfile", "MCQs", s.mcqs, bySubject ? "/qbank" : `/qbank?block=${cur.key}`]];
  return (
    <>
      <Crumbs items={[["Curriculum"]]} />
      <div className="page-title-row"><div><h1>Curriculum explorer</h1><p>1st Year MBBS, block by block. Every module has the same six subjects.</p></div>
        <nav className="seg" aria-label="Group the curriculum"><Link href="/browse" aria-current={!bySubject ? "page" : undefined}>By block</Link><Link href="/browse?by=subject" aria-current={bySubject ? "page" : undefined}>By subject</Link></nav></div>
      <div className="split explorer">
        <nav className="choices" aria-label={bySubject ? "Subjects" : "Blocks"}>{list.map((x) => { const y = summary(cat, rows, x.ids); return (
          <Link key={x.key} href={bySubject ? `/browse?by=subject&subject=${encodeURIComponent(x.key)}` : `/browse?block=${x.key}`} scroll={false} className="choice-card" aria-current={x === cur ? "true" : undefined}>
            <span className="thumb" style={{ background: x.tint, color: x.color }}><Plate of={x.plate} /></span><span className="grow"><b>{x.title}</b><small>{x.text}</small><Bar pct={y.pct} /></span><small>{y.done ? `${y.pct}%` : ""}</small></Link>); })}</nav>
        <section className="card detail" aria-label={cur.title}>
          <div className="detail-head"><div><h2>{cur.title}</h2><p>{cur.text}</p></div><Plate of={cur.plate} /></div>
          <nav className="under-tabs" aria-label="About this part">{TABS.map(([k, l]) => <Link key={k} href={`${at}&tab=${k}`} scroll={false} aria-current={k === tab ? "page" : undefined}>{l}</Link>)}</nav>
          {tab === "overview" && <>
            <h3>This {bySubject ? "subject" : "block"} includes</h3>
            <ul className="includes"><li><Icon name="layers" size={20} /><b>{inside.length}</b>{bySubject || inside.length !== 1 ? "modules" : "module"}</li><li><Icon name="list" size={20} /><b>{s.topics}</b>topics</li><li><Icon name="checkfile" size={20} /><b>{s.mcqs.toLocaleString("en-US")}</b>MCQs</li><li><Icon name="file" size={20} /><b>{s.notes}</b>notes</li></ul>
            <div className="inside">{inside.map((m) => <Link key={m.id} href={m.href}><span className="thumb"><Plate of={m.plate} /></span><span className="grow"><b>{m.t}</b><small>{[m.d, m.x.topics > 0 && plural(m.x.topics, "topic")].filter(Boolean).join(", ")}</small></span><Icon name="chev" size={18} /></Link>)}</div>
            <div className="prog"><span>{bySubject ? "Subject" : "Block"} progress</span><small>{s.done ? `${s.done} of ${s.topics} topics done` : pctText(0)}</small><Bar pct={s.pct} /></div>
            <Link className="btn" href={inside[0]?.href ?? "/browse"}>Open {inside[0]?.t}<Icon name="arrow" size={17} /></Link></>}
          {tab === "objectives" && (goals.length ? goals.map((t) => <div key={t.id} className="goal-list"><Link className="link" href={`/topic/${t.id}`}>{t.title}</Link><ul>{t.learning_objectives.map((g) => <li key={g}>{g}</li>)}</ul></div>) : <p className="none">No learning objectives are published for {cur.title}.</p>)}
          {tab === "resources" && <div className="inside">{res.map(([i, t, n, href]) => <Link key={t} href={href}><span className="mini"><Icon name={i} size={20} /></span><span className="grow"><b>{t}</b><small>{n ? `${n.toLocaleString("en-US")} published` : "None published"}</small></span><Icon name="chev" size={18} /></Link>)}</div>}
        </section>
      </div>
    </>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { TermPic } from "@/components/Pic";
import { Banner, Bar, Count, Crumbs, DoorCard, listWords, MINORS_HINT, subjectStyle, Tag, type IconName } from "@/components/ui";
import { getCatalog, placeOf, plural, type NoteItem } from "@/lib/student/catalog";
import { getProgressRows } from "@/lib/student/progress";
import { notesMeta } from "@/lib/student/reader";
import { idsIn, modulesOf, scopeOf, summary, type ScopeParams } from "@/lib/student/scope";
import { TopicShelf } from "./TopicShelf";

const KINDS = [
  ["lecture", "Lecture notes", "One set of notes for each topic, in the order it is taught."],
  ["textbook", "Textbook notes", "Only the textbook pages that belong to the topic you are on."],
  ["revision", "Revision notes", "Short notes for quick revision before a test."],
] as const;

const hrefOf = (n: NoteItem) => (n.kind === "textbook" ? `/read/chapter/${n.id}?topic=${n.topic_id}` : `/read/note/${n.id}`);

/** CME Notes: the kind first, then block, module, subject and topic, one drawn screen per step. */
export default async function Notes({ searchParams }: { searchParams: Promise<ScopeParams & { kind?: string }> }) {
  const sp = await searchParams;
  const kind = KINDS.find(([k]) => k === sp.kind);
  if (!kind) return (
    <>
      <div className="page-title-row"><span className="mini big"><Icon name="file" size={28} /></span><div><h1>CME Notes</h1><p>Three kinds of notes, read inside the website.</p></div></div>
      <Banner title="Notes for understanding and for the exam" text="Every topic has its own notes, next to its MCQs." hero="notes" chips={[["layers", "Follows your curriculum"], ["shield", "Checked by a second person"], ["pen", "Highlight and add your own"]]} />
      <div className="doors">{KINDS.map(([k, t, d]) => <DoorCard key={k} href={`/notes?kind=${k}`} card={k} title={t} text={d} />)}</div>
    </>);

  const [k, label, about] = kind, [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const { block, mod, subject } = scopeOf(cat, sp), items = cat.notes.filter((n) => n.kind === k), of = (ids: string[]) => items.filter((n) => n.topic_id && ids.includes(n.topic_id));
  const at = (q: string) => `/notes?kind=${k}${q}`;
  const trail: [string, string?][] = [["CME Notes", "/notes"], [label, at("")], ...(block ? [[block.title, at(`&block=${block.id}`)] as [string, string]] : []), ...(mod ? [[mod.title, at(`&module=${mod.id}`)] as [string, string]] : []), ...(subject ? [[subject.title] as [string]] : [])];
  trail[trail.length - 1] = [trail.at(-1)![0]];
  const here = subject ? `&subject=${subject.id}` : mod ? `&module=${mod.id}` : block ? `&block=${block.id}` : "";
  const kinds = <nav className="seg" aria-label="Kind of notes">{KINDS.map(([x, t]) => <Link key={x} href={`/notes?kind=${x}${here}`} aria-current={x === k ? "page" : undefined}>{t}</Link>)}</nav>;
  const band = (icon: IconName, title: string, sub: string, facts: [IconName, number, string][], pic?: string, pct?: { done: number; total: number; pct: number }) => (
    <section className={`navy-band${pic ? " with-pic" : ""}`} aria-label={title}>{pic && <div className="banner-art term"><TermPic of={pic} sizes="(max-width: 900px) 100vw, 480px" priority /></div>}<span className="mini big"><Icon name={icon} size={28} /></span><div className="grow"><h2>{title}</h2><p>{sub}</p></div>
      {pct && <div className="band-prog"><small>Overall progress</small><Bar pct={pct.pct} /><small>{`${pct.done} of ${pct.total} topics done`}</small></div>}
      <dl>{facts.filter(([, n]) => n > 0).map(([i, n, l]) => <div key={l}><Icon name={i} size={20} /><dd>{n}</dd><dt>{`${l}${n === 1 ? "" : "s"}`}</dt></div>)}</dl></section>);

  // ---- topics of a subject ----
  if (subject && mod && block) {
    const st = subjectStyle(subject.title), topics = cat.topics.filter((t) => t.subject_id === subject.id), mine = of(topics.map((t) => t.id)), pages = await notesMeta(mine);
    const cards = mine.map((n) => ({ id: `${n.id}-${n.topic_id}`, topic: placeOf(cat, n.topic_id)!.topic.title, title: n.title, meta: pages.get(n) ?? "", href: n.locked ? null : hrefOf(n) }));
    return (
      <><Crumbs items={trail} /><Banner tone="light" icon="file" title={label} text={about} of={subject.title} />
        {band(st.icon, subject.title, `${mod.title} module, ${block.title}`, [["list", topics.length, "topic"], ["file", mine.length, k === "textbook" ? "part" : "note"]])}
        <div className="section-row"><div><h2 className="block-title">Select a topic</h2><p>{subject.title === "Minors" ? `${MINORS_HINT}.` : `${label} for each topic of ${subject.title}.`}</p></div>{kinds}</div>
        {cards.length ? <TopicShelf cards={cards} pic={subject.title} /> : <p className="none boxed">{`No ${label.toLowerCase()} are published in ${subject.title} for ${mod.title}.`}</p>}</>);
  }

  // ---- subjects of a module ----
  if (mod && block) {
    const subjects = cat.subjects.filter((s) => s.module_id === mod.id);
    return (
      <><div className="section-row top"><h1>Notes</h1>{kinds}</div><Crumbs items={trail} />
        {band("layers", mod.title, `${block.title}, ${label.toLowerCase()}`, [["layers", subjects.length, "subject"], ["file", of(idsIn(cat, { module: mod.id })).length, "note"]], mod.title)}
        <h2 className="block-title">Select a subject</h2>
        <div className="doors side">{subjects.map((s) => { const n = of(idsIn(cat, { subject: s.id })).length, empty = s.title === "Minors" ? MINORS_HINT : "None published yet"; return <DoorCard key={s.id} href={at(`&subject=${s.id}`)} of={s.title} title={s.title} text={n ? plural(n, k === "textbook" ? "part" : "note") : empty} />; })}</div></>);
  }

  // ---- modules of a block ----
  if (block) {
    const s = summary(cat, rows, idsIn(cat, { block: block.id })), mods = modulesOf(cat, block.id);
    return (
      <><div className="page-title-row"><span className="mini big"><Icon name="file" size={28} /></span><div><h1>{label}</h1><p>{about}</p></div></div>
        <nav className="block-tabs" aria-label="Blocks">{cat.blocks.map((b) => <Link key={b.id} href={at(`&block=${b.id}`)} aria-current={b.id === block.id ? "page" : undefined}><Icon name="layers" size={22} /><span><b>{b.title}</b><small>{listWords(modulesOf(cat, b.id).map((m) => m.title))}</small></span></Link>)}</nav>
        <Crumbs items={trail} />
        {band("layers", block.title, listWords(mods.map((m) => m.title)), [["layers", mods.length, "module"], ["list", s.topics, "topic"], ["file", of(idsIn(cat, { block: block.id })).length, "note"]], block.title, { done: s.done, total: s.topics, pct: s.pct })}
        <div className="section-row"><h2 className="block-title">Select a module</h2><Link className="btn-ghost" href={`/browse?block=${block.id}`}>{`${block.title} overview`}</Link></div>
        <div className="doors two-up side">{mods.map((m) => { const ids = idsIn(cat, { module: m.id }), x = summary(cat, rows, ids); return <DoorCard key={m.id} href={at(`&module=${m.id}`)} of={m.title} title={m.title} text={<><span className="tags"><Count icon="layers" n={cat.subjects.filter((q) => q.module_id === m.id).length} one="subject" /><Count icon="list" n={x.topics} one="topic" /><Count icon="file" n={of(ids).length} one="note" /></span><Bar pct={x.pct} /></>} />; })}</div></>);
  }

  // ---- blocks ----
  const loose = items.filter((n) => !placeOf(cat, n.topic_id));
  const head = k === "revision" ? <Banner tone="light" icon="file" title={label} text={about} hero="revisionHero" /> : <Banner tone="light" icon={k === "textbook" ? "book" : "file"} title={label} text={about} />;
  return (
    <><Crumbs items={trail} />{head}
      <div className="section-row"><h2 className="block-title">Select a block</h2>{kinds}</div>
      <div className="doors side">{cat.blocks.map((b) => <DoorCard key={b.id} href={at(`&block=${b.id}`)} of={b.title} title={b.title} text={<>{listWords(modulesOf(cat, b.id).map((m) => m.title))}<span className="tags"><Tag icon="file">{plural(of(idsIn(cat, { block: b.id })).length, "note")}</Tag></span></>} />)}</div>
      {loose.length > 0 && <section className="card" aria-label="General"><h2>General</h2><ul className="lines">{loose.map((n) => <li key={n.id}><Icon name="file" size={20} />{n.locked ? <b className="grow muted">{n.title}</b> : <Link className="grow" href={hrefOf(n)}><b>{n.title}</b></Link>}</li>)}</ul></section>}</>);
}

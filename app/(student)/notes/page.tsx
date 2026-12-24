import { Fragment } from "react";
import { Banner, Bar, Count, Crumbs, DoorCard, listWords, MINORS_HINT, MinorsNote, PageHead, Strip, Tag } from "@/components/ui";
import { getCatalog, NOTE_KIND, plural, type NoteItem } from "@/lib/student/catalog";
import { getProgressRows } from "@/lib/student/progress";
import { notesMeta } from "@/lib/student/reader";
import { doneLine, idsIn, modulesOf, scopeOf, summary, type ScopeParams } from "@/lib/student/scope";
import { TopicShelf } from "./TopicShelf";

const KINDS = [
  ["master", NOTE_KIND.master, "The full notes of each topic, in the order it is taught.", "book"],
  ["revision", NOTE_KIND.revision, "Short notes for quick revision before a test.", "clock"],
] as const;

/** Said while a kind has nothing published at all, so no page promises what is not there. */
const NONE = { master: "None are published yet. The full notes of a topic open here once the team has checked them.", revision: "None are published yet. Short notes for the days before a test open here once the team has checked them." };

const hrefOf = (n: NoteItem) => (n.locked ? null : `/read/note/${n.id}`);

/** Notes: the kind first, then block, module, subject and topic, one screen per step. */
export default async function Notes({ searchParams }: { searchParams: Promise<ScopeParams & { kind?: string }> }) {
  const sp = await searchParams, kind = KINDS.find(([k]) => k === sp.kind);
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]), out = (k: string) => cat.notes.filter((n) => n.kind === k).length;
  if (!kind) return (
    <Fragment key="home">
      <PageHead icon="file" title="Notes" text="Read inside the website. Every note sits in its topic, next to its MCQs." />
      <div className="doors n2">{KINDS.map(([k, t, d]) => <DoorCard key={k} href={`/notes?kind=${k}`} card={k} title={t} text={<>{d}<span className="tags"><Tag icon="file">{out(k) ? plural(out(k), "note") : "None published yet"}</Tag></span></>} />)}</div>
      <Strip items={[["layers", "Follows your curriculum", "Block, module, subject, topic"], ["shield", "Checked by a second person", "Before it opens here"], ["pen", "Highlight and write", "Your own notes beside the page"]]} />
    </Fragment>);

  const [k, label, text, icon] = kind, { block, mod, subject } = scopeOf(cat, sp), items = cat.notes.filter((n) => n.kind === k), of = (ids: string[]) => items.filter((n) => ids.includes(n.topic_id));
  const at = (q: string) => `/notes?kind=${k}${q}`, some = (n: number, none = "None published yet") => (n ? plural(n, "note") : none);
  const levels = [["Notes", "/notes"], [label, at("")], ...(block ? [[block.title, at(`&block=${block.id}`)]] : []), ...(mod ? [[mod.title, at(`&module=${mod.id}`)]] : []), ...(subject ? [[subject.title, ""]] : [])] as [string, string][];
  const up = <Crumbs items={levels.slice(0, -1)} />;

  // ---- topics of a subject ----
  if (subject && mod && block) {
    const topics = cat.topics.filter((t) => t.subject_id === subject.id), mine = of(topics.map((t) => t.id)), pages = await notesMeta(mine);
    const cards = topics.flatMap((t) => mine.filter((n) => n.topic_id === t.id).map((n) => ({ id: n.id, topic: t.title, title: n.title, meta: pages.get(n) ?? "", href: hrefOf(n) })));
    return (
      <Fragment key={subject.id}>{up}<Banner title={subject.title} text={subject.title === "Minors" ? `${MINORS_HINT}.` : [plural(topics.length, "topic"), some(mine.length, "no notes yet")].join(", ")} of={subject.title} />
        {cards.length ? <TopicShelf cards={cards} pic={subject.title} /> : <p className="none boxed">{k === "master" ? `No Master Notes are published for ${subject.title} in ${mod.title} yet.` : `No Revision Notes are published for ${subject.title} in ${mod.title} yet.`}</p>}</Fragment>);
  }

  // ---- subjects of a module ----
  if (mod && block) {
    const subjects = cat.subjects.filter((s) => s.module_id === mod.id), ids = idsIn(cat, { module: mod.id });
    return (
      <Fragment key={mod.id}>{up}<Banner title={mod.title} text={[plural(subjects.length, "subject"), some(of(ids).length, "no notes yet")].join(", ")} of={mod.title} />
        <div className="doors">{subjects.map((s) => <DoorCard key={s.id} href={at(`&subject=${s.id}`)} of={s.title} title={s.title} text={some(of(idsIn(cat, { subject: s.id })).length)} />)}</div><MinorsNote /></Fragment>);
  }

  // ---- modules of a block ----
  if (block) {
    const s = summary(cat, rows, idsIn(cat, { block: block.id })), mods = modulesOf(cat, block.id);
    return (
      <Fragment key={block.id}>{up}<Banner title={block.title} text={[plural(mods.length, "module"), some(of(idsIn(cat, { block: block.id })).length, "no notes yet")].join(", ")} of={block.title} prog={[s.pct, doneLine(s)]} />
        <div className={`doors n${mods.length}`}>{mods.map((m) => { const ids = idsIn(cat, { module: m.id }), x = summary(cat, rows, ids); return <DoorCard key={m.id} href={at(`&module=${m.id}`)} of={m.title} title={m.title} text={<><span className="tags"><Count icon="layers" n={cat.subjects.filter((q) => q.module_id === m.id).length} one="subject" /><Count icon="list" n={x.topics} one="topic" /><Count icon="file" n={of(ids).length} one="note" /></span><Bar pct={x.pct} /><span>{doneLine(x)}</span></>} />; })}</div></Fragment>);
  }

  // ---- blocks ----
  return (
    <Fragment key={k}>{up}<PageHead icon={icon} title={label} text={items.length ? text : NONE[k]} />
      <div className="doors">{cat.blocks.map((b) => <DoorCard key={b.id} href={at(`&block=${b.id}`)} of={b.title} title={b.title} text={<>{listWords(modulesOf(cat, b.id).map((m) => m.title))}<span className="tags"><Tag icon="file">{some(of(idsIn(cat, { block: b.id })).length)}</Tag></span></>} />)}</div></Fragment>);
}

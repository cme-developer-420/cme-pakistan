import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ExamplePage } from "@/components/Examples";
import { ModuleCards } from "@/components/ModuleCards";
import { Plate } from "@/components/Plate";
import { LockedLink, subjectStyle } from "@/components/ui";
import { getCatalog, placeOf, type NoteItem } from "@/lib/student/catalog";
import { getProgressRows, trackerTree } from "@/lib/student/progress";
import { notesMeta } from "@/lib/student/reader";

const TABS = [["lecture", "Lecture notes", "One set of notes for each topic."], ["textbook", "Textbook notes", "Only the textbook pages that belong to the topic."], ["revision", "Revision notes", "Short notes for quick revision."]] as const;

export default async function NotesTab({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const sp = await searchParams;
  const [kind, label, about] = TABS.find((t) => t[0] === sp.kind) ?? TABS[0];
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const items = cat.notes.filter((n) => n.kind === kind);
  const pages = await notesMeta(items);
  // Grouped by module in curriculum order; notes without a topic close the list.
  const groups = [...cat.blocks.flatMap((b) => cat.modules.filter((m) => m.block_id === b.id)).map((m) => ({
    title: m.title,
    items: cat.subjects.filter((s) => s.module_id === m.id).flatMap((s) => cat.topics.filter((t) => t.subject_id === s.id)).flatMap((t) => items.filter((n) => n.topic_id === t.id)),
  })), { title: "General", items: items.filter((n) => !placeOf(cat, n.topic_id)) }].filter((g) => g.items.length);
  const row = (n: NoteItem) => {
    const p = placeOf(cat, n.topic_id), st = p && subjectStyle(p.subject.title);
    return (
      <div key={`${n.id}-${n.topic_id}`} className="contents-row">
        {st ? <span className="art" style={{ ["--tint" as string]: st.tint, ["--spine" as string]: st.color }}><Plate of={p.subject.title} /></span> : <Icon name="book" size={20} />}
        <span className="grow">
          {n.locked ? <b className="muted">{n.title}</b> : <Link className="cover" href={n.kind === "textbook" ? `/read/chapter/${n.id}?topic=${n.topic_id}` : `/read/note/${n.id}`}><b>{n.title}</b></Link>}
          <small>{[p && `${p.subject.title}, ${p.topic.title}`, pages.get(n)].filter(Boolean).join(", ")}</small>
        </span>
        {n.locked ? <span className="over"><LockedLink /></span> : <Icon name="chev" size={17} />}
      </div>);
  };
  return (
    <>
      <h1>Notes</h1>
      <p className="lede" style={{ marginBottom: 16 }}>{about}</p>
      <nav className="tabs" aria-label="Kinds of notes" >
        {TABS.map(([k, l]) => <Link key={k} href={`/notes?kind=${k}`} aria-current={k === kind ? "page" : undefined}>{l}</Link>)}
      </nav>
      {groups.length === 0 ? <><ExamplePage /><div className="sec-head"><h2>{label} by module</h2></div><ModuleCards cat={cat} tree={trackerTree(cat, rows)} /></>
        : groups.map((g) => <section key={g.title} className="contents" aria-label={g.title}><h3>{g.title}</h3>{g.items.map(row)}</section>)}
    </>
  );
}

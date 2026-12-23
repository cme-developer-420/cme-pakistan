import Link from "next/link";
import { BookmarkButton } from "@/components/BookmarkButton";
import { Icon } from "@/components/Icon";
import { Reader } from "@/components/Reader";
import { Crumbs, Empty, subjectStyle } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getOpenTopics, placeOf, plural, type NoteItem } from "@/lib/student/catalog";
import type { Readable } from "@/lib/student/reader";
import { inOrder } from "@/lib/student/scope";

const KIND = { lecture: "Lecture notes", textbook: "Textbook notes", revision: "Revision notes" } as const;
const hrefOf = (n: NoteItem) => (n.kind === "textbook" ? `/read/chapter/${n.id}?topic=${n.topic_id}` : `/read/note/${n.id}`);

/** Notes reader as drawn: topic title, its kinds of notes as tabs, contents, page, my notes. A locked note shows its title only, never content. */
export async function ReaderShell({ r, aiLocked, source }: { r: Exclude<Readable, { state: "missing" }>; aiLocked: boolean; source: string }) {
  if (r.state === "locked") return (
    <><Crumbs items={[["CME Notes", "/notes"], [r.title]]} /><Empty icon="lock" title={r.title} href="/plans" action="See plans">{`${KIND[r.kind as keyof typeof KIND] ?? "Notes"} are part of the paid plans.`}</Empty></>);
  const sb = await createClient(), chapter = r.kind === "textbook";
  const [cat, open, { data: own }, { data: marks }, { data: mark }] = await Promise.all([getCatalog(), getOpenTopics(), // RLS: this student's own rows only
    r.topicId ? sb.from("own_notes").select("id,body,quote,updated_at").eq("topic_id", r.topicId).order("updated_at", { ascending: false }).limit(200) : { data: [] },
    sb.from("highlights").select("id,selected_text,created_at").eq(chapter ? "chapter_id" : "note_id", r.id).order("created_at", { ascending: false }).limit(200),
    sb.from("bookmarks").select("id").eq("target_type", chapter ? "chapter" : "note").eq("target_id", r.id).maybeSingle(),
  ]);
  const place = placeOf(cat, r.topicId), here = place ? cat.notes.filter((n) => n.topic_id === place.topic.id) : [], mcqs = place ? cat.countOf(place.topic.id).mcqs : 0, goals = place?.topic.learning_objectives ?? [];
  // Previous and next: the same kind of notes, in curriculum order.
  const line = inOrder(cat).flatMap((t) => cat.notes.find((n) => n.topic_id === t.id && n.kind === r.kind && !n.locked) ?? []), i = line.findIndex((n) => n.topic_id === r.topicId);
  const others = here.filter((n) => n.kind === r.kind && n.id !== r.id), st = subjectStyle(place?.subject.title ?? "");
  const tabs = (
    <nav className="pill-tabs" aria-label="In this topic">
      {(Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => { const n = k === r.kind ? null : here.find((x) => x.kind === k), on = k === r.kind; if (!on && !n) return null; return on ? <b key={k} aria-current="page"><Icon name={k === "textbook" ? "book" : "file"} size={18} />{KIND[k]}</b> : n!.locked ? <Link key={k} href="/plans"><Icon name="lock" size={15} />{KIND[k]}</Link> : <Link key={k} href={hrefOf(n!)}><Icon name={k === "textbook" ? "book" : "file"} size={18} />{KIND[k]}</Link>; })}
      {mcqs > 0 && place && (!open || open.has(place.topic.id)) && <Link href={`/qbank?topic=${place.topic.id}`}><Icon name="help" size={18} />{`MCQs (${mcqs})`}</Link>}
    </nav>);
  return (
    <>
      <Crumbs items={place ? [["CME Notes", "/notes"], [place.block.title, `/notes?kind=${r.kind}&block=${place.block.id}`], [place.mod.title, `/notes?kind=${r.kind}&module=${place.mod.id}`], [place.subject.title, `/notes?kind=${r.kind}&subject=${place.subject.id}`], [place.topic.title]] : [["CME Notes", "/notes"], [r.title]]} />
      <Reader key={r.kind + r.id + r.topicId} url={r.url} pageFrom={r.pageFrom} source={source} topicId={place?.topic.id ?? null} paid={!aiLocked}
        notes={(own ?? []).map((n) => ({ id: n.id, body: n.body, quote: n.quote, at: n.updated_at }))} highlights={(marks ?? []).map((h) => ({ id: h.id, text: h.selected_text, at: h.created_at }))}
        prev={i > 0 ? hrefOf(line[i - 1]) : null} next={i >= 0 && line[i + 1] ? hrefOf(line[i + 1]) : null} tabs={tabs}
        title={<><span className="mini big" style={{ background: st.tint, color: st.color }}><Icon name={st.icon} size={28} /></span><div className="grow"><h1>{place?.topic.title ?? r.title}</h1><p>{`${r.title}${r.pages ? (chapter ? `, pages ${r.pageFrom}–${r.pageFrom + r.pages - 1} for this topic` : `, ${plural(r.pages, "page")}`) : ""}`}</p></div></>}
        bookmark={<BookmarkButton type={chapter ? "chapter" : "note"} id={r.id} back={chapter ? `/read/chapter/${r.id}` : `/read/note/${r.id}`} saved={!!mark} />}
        rail={others.length > 0 && <nav aria-label={`More ${KIND[r.kind].toLowerCase()}`}><h3>{`More ${KIND[r.kind].toLowerCase()}`}</h3>{others.map((n) => n.locked ? <span key={n.id} className="rail-link">{n.title}<Icon name="lock" size={14} /></span> : <Link key={n.id} className="rail-link" href={hrefOf(n)}>{n.title}</Link>)}</nav>}
        opening={goals.length > 0 && <section className="callout" aria-label="Learning objectives"><h2>After this topic you should be able to</h2><ul>{goals.map((g) => <li key={g}>{g}</li>)}</ul></section>} />
    </>);
}

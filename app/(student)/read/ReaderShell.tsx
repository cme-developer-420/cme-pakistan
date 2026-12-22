import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Empty } from "@/components/ui";
import { PdfViewer } from "@/components/PdfViewer";
import { getCatalog, getOpenTopics, placeOf, plural } from "@/lib/student/catalog";
import type { Readable } from "@/lib/student/reader";

const KIND: Record<string, string> = { lecture: "Lecture notes", revision: "Revision notes", textbook: "Textbook notes" };

/** Shared reader: contents rail, chapter opening with the topic's learning objectives, then the pages (globals.css hides the
 *  sidebar here and docks the AI Tutor at the side). Locked notes show a lock card with the title only, never content. */
export async function ReaderShell({ r, aiLocked, back, source }: { r: Exclude<Readable, { state: "missing" }>; aiLocked: boolean; back: string | null; source: string }) {
  if (r.state === "locked") return (
    <Empty icon="lock" title={r.title} href="/plans" action="See plans">{KIND[r.kind] ?? "Notes"} are part of the paid plans.</Empty>);
  const [cat, open] = await Promise.all([getCatalog(), getOpenTopics()]);
  const place = placeOf(cat, r.topicId);
  const others = place ? cat.notes.filter((n) => n.topic_id === place.topic.id && !(n.id === r.id && n.kind === r.kind)) : [];
  const mcqs = place ? cat.countOf(place.topic.id).mcqs : 0, goals = place?.topic.learning_objectives ?? [];
  const pages = !r.pages ? "" : r.kind === "textbook" ? `, pages ${r.pageFrom}–${r.pageFrom + r.pages - 1} for this topic` : `, ${plural(r.pages, "page")}`;
  return (
    <div className="reader">
      <header className="reader-bar">
        <Link href={back ?? "/notes"} className="btn-ghost"><Icon name="back" size={17} /><span>{back ? "Topic" : "Notes"}</span></Link>
        <p>{place ? `${place.mod.title}, ${place.subject.title}` : KIND[r.kind]}</p>
        {!aiLocked && <span className="muted small hint">Select any text to ask AI Tutor</span>}
      </header>
      <div className="reader-grid">
        <aside className="reader-rail" aria-label="Contents">
          <h2>Contents</h2>
          <nav id="reader-contents" aria-label="Pages" />
          {(others.length > 0 || mcqs > 0) && (
            <nav aria-label="In this topic">
              <h2>In this topic</h2>
              {others.map((n) => n.locked
                ? <span key={n.kind + n.id} className="rail-link"><span>{n.title}<small>{KIND[n.kind]}</small></span><Icon name="lock" size={14} /></span>
                : <Link key={n.kind + n.id} className="rail-link" href={n.kind === "textbook" ? `/read/chapter/${n.id}?topic=${place!.topic.id}` : `/read/note/${n.id}`}><span>{n.title}<small>{KIND[n.kind]}</small></span></Link>)}
              {mcqs > 0 && (!open || open.has(place!.topic.id)) && <Link className="rail-link" href={`/qbank/start?topic=${place!.topic.id}&mode=tutor`}><span>{plural(mcqs, "MCQ")}<small>Practise this topic</small></span></Link>}
            </nav>)}
        </aside>
        <article className="reader-page">
          <header className="chapter">
            <small>{KIND[r.kind]}{pages}</small>
            <h1>{r.title}</h1>
            {goals.length > 0 && <section className="callout" aria-label="Learning objectives"><h2>After this you should be able to</h2><ul>{goals.map((g) => <li key={g}>{g}</li>)}</ul></section>}
          </header>
          <PdfViewer key={r.url} url={r.url} pageFrom={r.pageFrom} aiLocked={aiLocked} source={source} />
        </article>
      </div>
    </div>
  );
}

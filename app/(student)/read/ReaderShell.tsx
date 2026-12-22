import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Empty } from "@/components/ui";
import { PdfViewer } from "@/components/PdfViewer";
import { plural } from "@/lib/student/catalog";
import type { Readable } from "@/lib/student/reader";

const KIND: Record<string, string> = { lecture: "Lecture notes", revision: "Revision notes", textbook: "Textbook notes" };

/** Shared reader frame: slim bar + in-site viewer across the full width (globals.css hides the sidebar here), or a lock card (title only, never content). */
export function ReaderShell({ r, aiLocked, back, source }: { r: Exclude<Readable, { state: "missing" }>; aiLocked: boolean; back: string | null; source: string }) {
  if (r.state === "locked") return (
    <Empty icon="lock" title={r.title} href="/plans" action="See plans">{KIND[r.kind] ?? "Notes"} are part of the paid plans.</Empty>);
  const pages = !r.pages ? "" : r.kind === "textbook" ? `, pages ${r.pageFrom}–${r.pageFrom + r.pages - 1} for this topic` : `, ${plural(r.pages, "page")}`;
  return (
    <div className="reader">
      <header className="reader-bar">
        <Link href={back ?? "/notes"} className="btn-ghost"><Icon name="back" size={17} /><span>{back ? "Topic" : "Notes"}</span></Link>
        <div><h1>{r.title}</h1><p>{KIND[r.kind]}{pages}</p></div>
        {!aiLocked && <span className="muted small hint">Select any text to ask AI Tutor</span>}
      </header>
      <PdfViewer key={r.url} url={r.url} pageFrom={r.pageFrom} aiLocked={aiLocked} source={source} />
    </div>
  );
}

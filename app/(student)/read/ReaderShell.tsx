import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PdfViewer } from "@/components/PdfViewer";
import type { Readable } from "@/lib/student/reader";

const KIND: Record<string, string> = { lecture: "Lecture notes", revision: "Revision notes", textbook: "Textbook notes" };

/** Shared reader frame: header + in-site viewer, or a lock card (title only, never content). */
export function ReaderShell({ r, aiLocked, back, source }: { r: Exclude<Readable, { state: "missing" }>; aiLocked: boolean; back: string | null; source: string }) {
  if (r.state === "locked") return (
    <div className="card empty" style={{ maxWidth: 560, margin: "40px auto" }}>
      <span className="icon-tile" style={{ margin: "0 auto 12px", background: "var(--blue-50)", color: "var(--blue-600)" }}><Icon name="lock" /></span>
      <h1 style={{ fontSize: 22, color: "var(--text)" }}>{r.title}</h1>
      <p>{KIND[r.kind] ?? "Notes"} are part of the paid plans.</p>
      <Link className="btn-link" href="/plans">See plans</Link>
    </div>);
  return (
    <>
      <div className="reader-head">
        {back && <Link href={back} className="btn-ghost" aria-label="Back to the topic"><Icon name="back" size={18} /></Link>}
        <span className="icon-tile sm" style={{ background: "var(--blue-50)", color: "var(--blue-600)" }}><Icon name={r.kind === "textbook" ? "library" : r.kind === "revision" ? "pen" : "book"} size={20} /></span>
        <div><h1>{r.title}</h1><p className="muted small">{KIND[r.kind]}{r.kind === "textbook" && r.pages ? ` · pages ${r.pageFrom}–${r.pageFrom + r.pages - 1} for this topic` : r.pages ? ` · ${r.pages} pages` : ""} · Select text to ask the AI doctor</p></div>
      </div>
      <PdfViewer key={r.url} url={r.url} pageFrom={r.pageFrom} aiLocked={aiLocked} source={source} />
    </>
  );
}

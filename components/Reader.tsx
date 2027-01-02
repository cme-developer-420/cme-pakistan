"use client";

import Link from "./Link";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { addHighlight, addOwnNote, editOwnNote, removeOwn, type OwnHighlight, type OwnNote } from "@/lib/student/own-notes";
import { Ask } from "./Ask";
import { Icon } from "./Icon";
import { PdfViewer, type Place } from "./PdfViewer";
import type { StoredFile } from "@/lib/r2";

type Props = {
  file: StoredFile; source: string; start: Place | null; topicId: string | null; paid: boolean; notes: OwnNote[]; highlights: OwnHighlight[];
  bookmark: ReactNode; tabs: ReactNode; rail: ReactNode; opening: ReactNode; prev: string | null; next: string | null; title: ReactNode;
};
const when = (t: string) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" });

/** The drawn reader: contents, the page, then my notes and highlights. Notes and highlights live in this state, so saving one never reloads the PDF. */
export function Reader(p: Props) {
  const work = useRef<HTMLDivElement>(null), [notes, setNotes] = useState(p.notes), [marks, setMarks] = useState(p.highlights), [tab, setTab] = useState<"notes" | "marks">("notes");
  const [rail, setRail] = useState(true), [pane, setPane] = useState(true), [draft, setDraft] = useState<{ id?: string; body: string; quote: string | null } | null>(null), [going, setGoing] = useState<{ kind: "note" | "highlight"; id: string; text: string } | null>(null), [msg, setMsg] = useState(""), [busy, start] = useTransition();
  const highlight = (text: string) => start(async () => { const r = await addHighlight(p.source, text); if (r.item) { setMarks((l) => [r.item!, ...l]); setTab("marks"); setPane(true); } setMsg(r.error ?? "Highlight saved"); });
  const save = () => draft && start(async () => {
    const r = draft.id ? await editOwnNote(draft.id, draft.body) : await addOwnNote(p.topicId!, draft.body, draft.quote);
    if (!r.item) return setMsg(r.error ?? "");
    setNotes((l) => (draft.id ? l.map((n) => (n.id === draft.id ? { ...n, body: draft.body.trim(), at: r.item!.at } : n)) : [r.item as OwnNote, ...l]));
    setDraft(null); setMsg("Note saved");
  });
  const remove = ({ kind, id }: { kind: "note" | "highlight"; id: string }) => { setGoing(null); start(async () => { const r = await removeOwn(kind, id); if (!r.ok) return setMsg("That was not removed. Please try again."); if (kind === "note") setNotes((l) => l.filter((n) => n.id !== id)); else setMarks((l) => l.filter((n) => n.id !== id)); setMsg("Removed"); }); };
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : work.current?.requestFullscreen?.());
  const step = (href: string | null, icon: "back" | "chev", label: string) => href ? <Link className="icon-btn boxed" href={href} aria-label={label} title={label}><Icon name={icon} size={18} /></Link> : <span className="icon-btn boxed" aria-disabled="true"><Icon name={icon} size={18} /></span>;
  return (
    <div className="reader" ref={work} data-rail={rail ? "1" : "0"} data-pane={pane ? "1" : "0"}>
      <div className="reader-title">{p.title}</div>
      {/* Stays on screen while the pages scroll, so nothing here needs a trip back to the top. */}
      <div className="reader-tools">{p.tabs}<div className="title-side">{step(p.prev, "back", "Previous topic")}{step(p.next, "chev", "Next topic")}<button type="button" className="icon-btn boxed hide-m" onClick={full} aria-label="Full screen" title="Full screen"><Icon name="expand" size={18} /></button>{p.bookmark}</div></div>
      <div className="reader-grid">
        <aside className="reader-rail" aria-label="Contents">
          <header><h2>Contents</h2><button type="button" className="icon-btn" aria-expanded={rail} aria-label={rail ? "Hide the contents" : "Show the contents"} onClick={() => setRail(!rail)}><Icon name={rail ? "back" : "list"} size={17} /></button></header>
          <div className="rail-body"><nav id="reader-contents" aria-label="Pages" />{p.rail}</div>
        </aside>
        <article className="reader-page">{p.opening}<PdfViewer file={p.file} aiLocked={!p.paid} source={p.source} start={p.start} saved={marks.map((x) => x.text)} onHighlight={p.paid ? highlight : undefined} onNote={p.paid && p.topicId ? (quote) => { setDraft({ body: "", quote }); setTab("notes"); setPane(true); } : undefined} /></article>
        <aside className="reader-pane" aria-label="Notes and highlights">
          <header><Icon name="pen" size={20} /><h2>Notes &amp; highlights</h2><button type="button" className="icon-btn" aria-expanded={pane} aria-label={pane ? "Hide notes and highlights" : "Show notes and highlights"} onClick={() => setPane(!pane)}><Icon name={pane ? "chev" : "pen"} size={17} /></button></header>
          <div className="pane-body">
            <div className="seg" role="tablist"><button type="button" role="tab" aria-selected={tab === "notes"} onClick={() => setTab("notes")}>{`My notes${notes.length > 0 ? ` (${notes.length})` : ""}`}</button><button type="button" role="tab" aria-selected={tab === "marks"} onClick={() => setTab("marks")}>{`Highlights${marks.length > 0 ? ` (${marks.length})` : ""}`}</button></div>
            {draft && <form className="own-note" onSubmit={(e) => { e.preventDefault(); save(); }}>{draft.quote && <blockquote>{draft.quote}</blockquote>}<label className="sr-only" htmlFor="own-note">Your note</label><textarea id="own-note" autoFocus rows={5} maxLength={5000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Write your note" /><div className="title-side"><button className="btn" disabled={busy || !draft.body.trim()}>Save note</button><button type="button" className="link-btn" onClick={() => setDraft(null)}>Cancel</button></div></form>}
            <p className="pane-msg" role="status">{msg}</p>
            {tab === "notes" && (notes.length ? notes.map((n) => <article key={n.id} className="own"><header><Icon name="file" size={16} /><b>Note</b><small>{when(n.at)}</small></header>{n.quote && <blockquote>{n.quote}</blockquote>}<p>{n.body}</p><footer>{p.paid && <button type="button" className="link-btn" onClick={() => setDraft({ id: n.id, body: n.body, quote: n.quote })}>Edit</button>}<button type="button" className="link-btn" onClick={() => setGoing({ kind: "note", id: n.id, text: n.body })}>Delete</button></footer></article>) : !draft && <p className="none">{p.paid ? "Your own notes on this topic are kept here. Only you can see them." : "Write your own notes beside the page."}</p>)}
            {tab === "marks" && (marks.length ? marks.map((h) => <article key={h.id} className="own mark"><header><Icon name="pen" size={16} /><b>Highlight</b><small>{when(h.at)}</small></header><p>{h.text}</p><footer><button type="button" className="link-btn" onClick={() => setGoing({ kind: "highlight", id: h.id, text: h.text })}>Remove</button></footer></article>) : <p className="none">{p.paid ? "Select a line on the page and choose Highlight." : "Lines you highlight are listed here."}</p>)}
            {p.paid ? p.topicId && !draft && <button type="button" className="btn-ghost add-note" onClick={() => { setDraft({ body: "", quote: null }); setTab("notes"); }}><Icon name="plus" size={18} />Add a new note</button> : <Link className="lock-chip" href="/plans"><Icon name="lock" size={15} /> On paid plans</Link>}
          </div>
        </aside>
      </div>
      {going && <Ask title={going.kind === "note" ? "Delete this note?" : "Remove this highlight?"} no="Cancel" yes={going.kind === "note" ? "Delete" : "Remove"} danger onNo={() => setGoing(null)} onYes={() => remove(going)}>{`“${going.text.slice(0, 90)}${going.text.length > 90 ? "…" : ""}” ${going.kind === "note" ? "cannot be brought back." : "is no longer marked on the page."}`}</Ask>}
    </div>);
}

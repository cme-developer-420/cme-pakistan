"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";

type Props = {
  url: string;           // short-lived signed URL issued by the server after the plan check
  pageFrom?: number;     // first real page number (textbook ranges keep the book's numbering)
  aiLocked: boolean;     // Free: Ask AI goes to Plans, zero AI use; paid: opens the AI Tutor panel
  source: string;        // "note:<id>" | "chapter:<id>:<topic>" — sent with Highlight Ask AI
  compact?: boolean;     // notes panel inside Tutor mode
  saved?: string[];      // this student's highlights, marked on the page
  onHighlight?: (text: string) => void;
  onNote?: (text: string) => void;
};

type Entry = { title: string; page: number };
/** The file's own bookmarks when it has them, else its pages. Fills the contents rail of the reader. */
async function contentsOf(doc: PDFDocumentProxy, pageFrom: number): Promise<Entry[]> {
  const out: Entry[] = [];
  for (const o of (await doc.getOutline().catch(() => null)) ?? []) {
    try {
      const dest = typeof o.dest === "string" ? await doc.getDestination(o.dest) : o.dest;
      if (dest?.[0]) out.push({ title: o.title, page: (await doc.getPageIndex(dest[0])) + 1 });
    } catch { /* a broken bookmark is left out */ }
  }
  return out.length ? out : Array.from({ length: doc.numPages }, (_, i) => ({ title: `Page ${pageFrom + i}`, page: i + 1 }));
}

/** Marks the saved highlights in the text layers that exist so far (CSS Custom Highlight API; older browsers show the list only). */
function paint(box: HTMLElement, saved: string[]) {
  if (!("highlights" in CSS)) return;
  const ranges: Range[] = [];
  for (const layer of box.querySelectorAll(".textLayer")) {
    const at: [Text, number][] = []; let flat = "";
    const walk = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) for (let i = 0; i < n.data.length; i++) if (!/\s/.test(n.data[i])) { flat += n.data[i]; at.push([n, i]); }
    for (const s of saved) {
      const key = s.replace(/\s+/g, ""), i = key.length > 2 ? flat.indexOf(key) : -1;
      if (i < 0) continue;
      const r = new Range(), [a, b] = [at[i], at[i + key.length - 1]];
      r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + 1); ranges.push(r);
    }
  }
  CSS.highlights.set("saved", new Highlight(...ranges));
}

/** In-site PDF reader: pages rendered on demand, selectable text, no download control. */
export function PdfViewer({ url, pageFrom = 1, aiLocked, source, compact, saved, onHighlight, onNote }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.414);
  const [error, setError] = useState<"" | "expired" | "failed">("");
  const [contents, setContents] = useState<Entry[]>([]);
  const [rail, setRail] = useState<HTMLElement | null>(null);
  const [ask, setAsk] = useState<{ text: string; x: number; y: number } | null>(null);

  useEffect(() => {
    let live = true, task: { destroy: () => Promise<void> } | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const t = pdfjs.getDocument({ url, disableAutoFetch: true, disableStream: true, rangeChunkSize: 256 * 1024 }); task = t;
        const loaded = await t.promise;
        const first = await loaded.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        if (live) { setRatio(vp.height / vp.width); setDoc(loaded); }
        const target = document.getElementById("reader-contents");
        if (target && live) { const list = await contentsOf(loaded, pageFrom); if (live) { setContents(list); setRail(target); } }
      } catch (e) {
        if (live) setError(/403|expired|Unexpected server response/i.test(String(e)) ? "expired" : "failed");
      }
    })();
    return () => { live = false; task?.destroy(); };
  }, [url, pageFrom]);

  const marks = useRef(saved);
  useEffect(() => { marks.current = saved; if (box.current && saved) paint(box.current, saved); }, [saved]);
  useEffect(() => () => { if ("highlights" in CSS) CSS.highlights.delete("saved"); }, []);

  const half = onNote ? 170 : 90; // half the width of the bar
  useEffect(() => {
    const el = box.current; if (!el) return;
    const onUp = () => {
      const sel = window.getSelection(); const text = sel?.toString().replace(/\s+/g, " ").trim() ?? "";
      if (!sel || !text || text.length < 3 || !el.contains(sel.anchorNode)) return setAsk(null);
      const r = sel.getRangeAt(0).getBoundingClientRect(), b = el.getBoundingClientRect();
      setAsk({ text: text.slice(0, 600), x: Math.min(Math.max(r.left - b.left + r.width / 2, half), b.width - half), y: r.top - b.top + el.scrollTop - 46 });
    };
    el.addEventListener("mouseup", onUp); el.addEventListener("touchend", onUp);
    return () => { el.removeEventListener("mouseup", onUp); el.removeEventListener("touchend", onUp); };
  }, [half]);

  if (error) return (
    <div className="card empty">
      <h2>{error === "expired" ? "This page was open for a long time" : "This file could not be opened"}</h2>
      <p>{error === "expired" ? "Load it again to keep reading." : "Check your connection, then load it again."}</p>
      <button className="btn-primary" onClick={() => router.refresh()}>Load again</button>
    </div>);

  return (
    <div ref={box} className={`pdf${compact ? " compact" : ""}`} onContextMenu={(e) => e.preventDefault()}>
      {rail && createPortal(contents.map((c, i) => <button key={i} type="button" className="rail-link" onClick={() => box.current?.querySelectorAll(".pdf-wrap")[c.page - 1]?.scrollIntoView({ behavior: "smooth", block: "start" })}>{c.title}</button>), rail)}
      {!doc && <div className="pdf-page skeleton" style={{ aspectRatio: `1 / ${ratio}` }} aria-busy="true" />}
      {doc && Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} label={pageFrom + i} ratio={ratio} onExpired={() => setError("expired")} onText={() => { if (box.current && marks.current) paint(box.current, marks.current); }} />)}
      {ask && <div className="ask-bar" role="toolbar" aria-label="Selected text" style={{ left: ask.x, top: Math.max(ask.y, 0) }} onMouseDown={(e) => e.preventDefault()}>
        {onHighlight && <button type="button" onClick={() => { onHighlight(ask.text); setAsk(null); }}><Icon name="pen" size={16} />Highlight</button>}
        {onNote && <button type="button" onClick={() => { onNote(ask.text); setAsk(null); }}><Icon name="file" size={16} />Add note</button>}
        {aiLocked ? <a href="/plans" target={compact ? "_blank" : undefined}><Icon name="lock" size={15} />Ask AI is on paid plans</a>
          : <button type="button" onClick={() => { openTutor({ highlight: { text: ask.text, from: source } }); setAsk(null); }}><Icon name="bot" size={16} />Ask AI</button>}
        {onNote && <button type="button" aria-label="Copy the selected text" title="Copy" onClick={() => { navigator.clipboard?.writeText(ask.text); setAsk(null); }}><Icon name="copy" size={16} /></button>}
      </div>}
    </div>
  );
}

function Page({ doc, n, label, ratio, onExpired, onText }: { doc: PDFDocumentProxy; n: number; label: number; ratio: number; onExpired: () => void; onText: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const expired = useRef(onExpired), ready = useRef(onText); // stable: a new parent callback must not restart rendering
  useEffect(() => { expired.current = onExpired; ready.current = onText; }, [onExpired, onText]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let fit: ResizeObserver | null = null;
    // One render per element (guards React's double effect run in development and re-renders).
    const io = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || el.dataset.state) return;
      el.dataset.state = "rendering"; io.disconnect();
      try {
        const { TextLayer } = await import("pdfjs-dist");
        const page = await doc.getPage(n);
        const width = el.clientWidth, base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: width / base.width });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = "100%"; canvas.style.height = "100%";
        await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
        if (!el.isConnected) return;
        const text = document.createElement("div"); text.className = "textLayer";
        el.style.setProperty("--total-scale-factor", String(vp.scale));
        el.replaceChildren(canvas, text);
        fit = new ResizeObserver(() => el.style.setProperty("--total-scale-factor", String(el.clientWidth / base.width))); fit.observe(el); // the AI side panel narrows the page
        await new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: vp }).render();
        el.dataset.state = "done"; ready.current();
      } catch (e) {
        delete el.dataset.state;
        if (/403|Unexpected server response/i.test(String(e))) expired.current(); else setFailed(true);
      }
    }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => { io.disconnect(); fit?.disconnect(); };
  }, [doc, n, attempt]);
  return (
    <figure className="pdf-wrap">
      <div ref={ref} className="pdf-page" style={{ aspectRatio: `1 / ${ratio}` }} aria-label={`Page ${label}`}>
        {failed && <button className="btn-ghost pdf-retry" onClick={() => { setFailed(false); setAttempt((x) => x + 1); }}>{`Page ${label} did not load. Try again`}</button>}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

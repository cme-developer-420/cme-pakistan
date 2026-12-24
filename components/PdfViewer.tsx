"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";

/** A place in a note: the page, and how far down it (0 to 1). The same line on a laptop and on a phone. */
export type Place = { page: number; part: number };

type Props = {
  url: string;           // short-lived signed URL issued by the server after the plan check
  aiLocked: boolean;     // Free: Ask AI goes to Plans, zero AI use; paid: opens the AI Tutor panel
  source: string;        // "note:<id>", sent with Highlight Ask AI
  start: Place | null;   // where this student stopped last time, from the server
  compact?: boolean;     // notes panel inside Tutor mode
  saved?: string[];      // this student's highlights, marked on the page
  onHighlight?: (text: string) => void;
  onNote?: (text: string) => void;
};

type Entry = { title: string; page: number };
/** The file's own bookmarks when it has them, else its pages. Fills the contents rail of the reader. */
async function contentsOf(doc: PDFDocumentProxy): Promise<Entry[]> {
  const out: Entry[] = [];
  for (const o of (await doc.getOutline().catch(() => null)) ?? []) {
    try {
      const dest = typeof o.dest === "string" ? await doc.getDestination(o.dest) : o.dest;
      if (dest?.[0]) out.push({ title: o.title, page: (await doc.getPageIndex(dest[0])) + 1 });
    } catch { /* a broken bookmark is left out */ }
  }
  return out.length ? out : Array.from({ length: doc.numPages }, (_, i) => ({ title: `Page ${i + 1}`, page: i + 1 }));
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

/** The newest place per note in this tab: going back inside the website shows a page that was made before the last save. */
const newest = new Map<string, Place>();
/** Places this tab was given or has sent. The server names another one: it was read further on another device, and that place counts. */
const known = new Set<string>(), keyOf = (id: string, p: Place) => `${id} ${p.page} ${p.part.toFixed(3)}`;
/** The save on its way. The next one waits for it, so a slow old place never arrives after a newer one. */
const saves = { last: Promise.resolve() };

/** Opens the note where the student stopped, and keeps the place while they read. Works in the window, in full screen and in the Tutor Mode panel. */
function usePlace(box: RefObject<HTMLDivElement | null>, doc: PDFDocumentProxy | null, source: string, start: Place | null, compact?: boolean) {
  const [at, setAt] = useState<Place>({ page: 1, part: 0 }), [resumed, setResumed] = useState<Place | null>(null), first = useRef(start), id = source.split(":")[1];
  const line = useCallback(() => (compact || document.fullscreenElement ? 12 : 84), [compact]); // the line under the top bar where reading happens
  const go = useCallback((p: Place) => {
    const pages = box.current?.querySelectorAll(".pdf-page"), scroller = document.fullscreenElement ?? window; if (!pages?.length) return;
    if (p.page === 1 && p.part < 0.01) return scroller.scrollTo({ top: 0, behavior: "instant" });
    const r = pages[Math.min(p.page, pages.length) - 1].getBoundingClientRect();
    scroller.scrollBy({ top: r.top + r.height * p.part - line(), behavior: "instant" });
  }, [box, line]);

  useEffect(() => {
    if (!doc) return;
    let wait = 0, kept = first.current;
    const given = first.current, from = given && !known.has(keyOf(id, given)) ? given : newest.get(id) ?? given;
    if (given) known.add(keyOf(id, given)); if (from) newest.set(id, from);
    const send = (now = false) => { // now: the page is closing and cannot wait
      clearTimeout(wait); wait = 0; const p = newest.get(id); if (!p || (kept && p.page === kept.page && Math.abs(p.part - kept.part) < 0.003)) return;
      kept = p; known.add(keyOf(id, p)); const post = () => fetch("/api/reading", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: id, ...p }), keepalive: true }).then((r) => { if (!r.ok) kept = null; }, () => { kept = null; });
      saves.last = now ? post() : saves.last.then(post);
    };
    const here = (): Place | null => {
      const pages = [...(box.current?.querySelectorAll(".pdf-page") ?? [])].map((x) => x.getBoundingClientRect()); if (!pages[0]?.height) return null; // the page is on its way out
      const i = pages.findLastIndex((r) => r.top <= line() + 1), r = pages[i];
      return r ? { page: i + 1, part: Math.round(Math.min(1, Math.max(0, (line() - r.top) / r.height)) * 1000) / 1000 } : { page: 1, part: 0 };
    };
    const read = () => { const p = here(); if (!p) return;
      newest.set(id, p); setAt(p); clearTimeout(wait); wait = window.setTimeout(() => send(), 800);
    };
    const hidden = () => { if (document.visibilityState === "hidden" && wait) send(true); }, close = () => { if (wait) send(true); };
    const screen = () => { const p = newest.get(id); if (p) requestAnimationFrame(() => go(p)); }; // full screen scrolls for itself, from its own top
    if (from && (from.page > 1 || from.part >= 0.01)) requestAnimationFrame(() => { go(from); const p = here() ?? from; kept = p; setAt(p); setResumed(p); }); // a big screen may show the end of a short note before reaching the line: opening it is not reading, so the saved place stays
    document.addEventListener("scroll", read, { capture: true, passive: true }); document.addEventListener("fullscreenchange", screen); document.addEventListener("visibilitychange", hidden); window.addEventListener("pagehide", close);
    return () => { document.removeEventListener("scroll", read, true); document.removeEventListener("fullscreenchange", screen); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", close); if (wait) send(); };
  }, [box, doc, id, go, line]);

  return { at, resumed: resumed?.page === at.page && Math.abs(resumed.part - at.part) < 0.03, toStart: () => go({ page: 1, part: 0 }) };
}

const EDGE = 0.07; // a printed page keeps about this much of its width free beside the text
/** How much white to add at the right of a page whose text runs up to its edge, as a share of the width. 0 for a page with a margin of its own. */
function missingMargin(items: readonly unknown[], width: number) {
  let right = 0, left = width;
  for (const t of items as { str?: string; width: number; transform: number[] }[]) if (t.str?.trim() && !t.transform[1]) { right = Math.max(right, t.transform[4] + t.width); left = Math.min(left, t.transform[4]); }
  const want = Math.min(EDGE, Math.max(0.04, left / width)), has = (width - right) / width;
  return right && has < want - 0.005 ? Math.min(0.12, (want - has) / (1 - has)) : 0;
}

/** In-site PDF reader: pages rendered on demand, selectable text, no download control. */
export function PdfViewer({ url, aiLocked, source, start, compact, saved, onHighlight, onNote }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.414);
  const [error, setError] = useState<"" | "expired" | "failed">("");
  const [contents, setContents] = useState<Entry[]>([]);
  const [rail, setRail] = useState<HTMLElement | null>(null);
  const [ask, setAsk] = useState<{ text: string; x: number; y: number } | null>(null);
  const { at, resumed, toStart } = usePlace(box, doc, source, start, compact);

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
        if (target && live) { const list = await contentsOf(loaded); if (live) { setContents(list); setRail(target); } }
      } catch (e) {
        if (live) setError(/403|expired|Unexpected server response/i.test(String(e)) ? "expired" : "failed");
      }
    })();
    return () => { live = false; task?.destroy(); };
  }, [url]);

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
      {!doc && <div className="pdf-page loading" style={{ aspectRatio: `1 / ${ratio}` }} role="status"><p><i className="spin" />Opening the notes…</p></div>}
      {doc && Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} ratio={ratio} onExpired={() => setError("expired")} onText={() => { if (box.current && marks.current) paint(box.current, marks.current); }} />)}
      {doc && (at.page > 1 || at.part >= 0.05) && <div className="read-place"><span role="status">{resumed && <b>You stopped here.</b>}{` Page ${at.page} of ${doc.numPages}`}</span><button type="button" onClick={toStart}><Icon name="up" size={16} />Back to start</button></div>}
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

function Page({ doc, n, ratio, onExpired, onText }: { doc: PDFDocumentProxy; n: number; ratio: number; onExpired: () => void; onText: () => void }) {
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
        const base = page.getViewport({ scale: 1 }), words = await page.getTextContent(), share = 1 - missingMargin(words.items, base.width);
        const vp = page.getViewport({ scale: (el.clientWidth * share) / base.width });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = "100%"; canvas.style.height = "auto";
        await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
        if (!el.isConnected) return;
        const text = document.createElement("div"), sheet = document.createElement("div"); text.className = "textLayer"; sheet.className = "pdf-sheet"; sheet.style.width = `${share * 100}%`; sheet.append(canvas, text);
        el.style.setProperty("--total-scale-factor", String(vp.scale));
        el.replaceChildren(sheet);
        fit = new ResizeObserver(() => el.style.setProperty("--total-scale-factor", String((el.clientWidth * share) / base.width))); fit.observe(el); // the AI side panel narrows the page
        await new TextLayer({ textContentSource: words, container: text, viewport: vp }).render();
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
      <div ref={ref} className="pdf-page" style={{ aspectRatio: `1 / ${ratio}` }} aria-label={`Page ${n}`}>
        {failed && <button className="btn-ghost pdf-retry" onClick={() => { setFailed(false); setAttempt((x) => x + 1); }}>{`Page ${n} did not load. Try again`}</button>}
      </div>
      <figcaption>{n}</figcaption>
    </figure>
  );
}

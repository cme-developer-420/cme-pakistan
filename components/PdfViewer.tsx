"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";
import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";
import { NoteFile } from "./note-file";
import type { StoredFile } from "@/lib/r2";

/** A place in a note: the page, and how far down it (0 to 1). The same line on a laptop and on a phone. */
export type Place = { page: number; part: number; at?: string }; // at: when the server saved it

type Props = {
  file: StoredFile;      // short-lived link and device key, issued by the server after the plan check
  aiLocked: boolean;     // Free: Ask AI goes to Plans, zero AI use; paid: opens the AI Tutor panel
  source: string;        // "note:<id>", sent with Highlight Ask AI
  start: Place | null;   // where this student stopped last time, from the server
  compact?: boolean;     // notes panel inside Tutor mode: a readable zoom, and it scrolls in its own box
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
/** A place from the server counts when it was saved after the one this tab holds: it was read on since, here or on another device. */
const later = (a: Place, b: Place) => !b.at || Date.parse(a.at ?? "") > Date.parse(b.at);
/** The save on its way. The next one waits for it, so a slow old place never arrives after a newer one. */
const saves = { last: Promise.resolve() };

/** Opens the note where the student stopped, and keeps the place while they read. Works in the window, in full screen and in the Tutor Mode panel. */
function usePlace(box: RefObject<HTMLDivElement | null>, doc: PDFDocumentProxy | null, source: string, start: Place | null, compact?: boolean) {
  const [at, setAt] = useState<Place>({ page: 1, part: 0 }), [resumed, setResumed] = useState<Place | null>(null), first = useRef(start), id = source.split(":")[1];
  const line = useCallback(() => { // the line under the bars at the top, where reading happens
    if (compact) return (box.current?.getBoundingClientRect().top ?? 0) + 12;
    const bar = box.current?.closest(".reader")?.querySelector<HTMLElement>(".reader-tools"); // the reader controls, which stay on screen
    return bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight + 12 : document.fullscreenElement ? 12 : 84;
  }, [box, compact]);
  const held = useRef(-1), opened = useRef(false); // where the panel itself put the page: that is not reading
  /** The place at a height of the screen. A page of the panel shows only a part of its sheet (y0 to y1), so the place means the same line everywhere. */
  const spot = useCallback((y: number): Place | null => {
    const pages = [...(box.current?.querySelectorAll<HTMLElement>(".pdf-page") ?? [])], at = pages.map((x) => x.getBoundingClientRect()); if (!at[0]?.height) return null; // the page is on its way out
    if (compact && box.current!.scrollTop < 2) return { page: 1, part: 0 };
    const i = at.findLastIndex((r) => r.top <= y + 1); if (i < 0) return { page: 1, part: 0 };
    const { y0 = 0, y1 = 1 } = pages[i].dataset, share = Math.min(1, Math.max(0, (y - at[i].top) / at[i].height));
    return { page: i + 1, part: Number(y0) + share * (Number(y1) - Number(y0)) };
  }, [box, compact]);
  const go = useCallback((p: Place, y = line()) => {
    const pages = box.current?.querySelectorAll<HTMLElement>(".pdf-page"), scroller = compact ? box.current! : document.fullscreenElement ?? window; if (!pages?.length) return;
    if (p.page === 1 && p.part < 0.01) return scroller.scrollTo({ top: 0, behavior: "instant" });
    const el = pages[Math.min(p.page, pages.length) - 1], r = el.getBoundingClientRect(), { y0 = 0, y1 = 1 } = el.dataset;
    scroller.scrollBy({ top: r.top + r.height * Math.min(1, Math.max(0, (p.part - Number(y0)) / (Number(y1) - Number(y0)))) - y, behavior: "instant" });
  }, [box, line, compact]);
  /** Panel only: changes a size and keeps the same line in view, or the middle of the view when zooming. */
  const hold = useCallback((change: () => void, middle = false) => {
    const el = box.current; if (!el) return change();
    const y = middle ? el.getBoundingClientRect().top + el.clientHeight / 2 : line(), top = el.scrollTop < 2, p = spot(y), side = el.scrollLeft, share = (side + el.clientWidth / 2) / el.scrollWidth;
    flushSync(change);
    if (p && !top) go(p, y);
    if (middle && side > 0) el.scrollTo({ left: share * el.scrollWidth - el.clientWidth / 2, behavior: "instant" });
    held.current = el.scrollTop;
  }, [box, line, spot, go]);

  useEffect(() => {
    if (!doc) return;
    let wait = 0, kept = opened.current ? newest.get(id) ?? first.current : first.current;
    const given = first.current, mine = newest.get(id), from = given && (!mine || later(given, mine)) ? given : mine ?? given;
    if (from) newest.set(id, from);
    const send = (now = false) => { // now: the page is closing and cannot wait
      clearTimeout(wait); wait = 0; const p = newest.get(id); if (!source.startsWith("note:") || !p || (kept && p.page === kept.page && Math.abs(p.part - kept.part) < 0.003)) return;
      kept = p; const post = () => fetch("/api/reading", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: id, page: p.page, part: p.part }), keepalive: true }).then((r) => { if (!r.ok) kept = null; else { const now = newest.get(id), at = r.headers.get("x-saved-at"); if (now && at) now.at = at; } }, () => { kept = null; });
      saves.last = now ? post() : saves.last.then(post);
    };
    const here = (): Place | null => { const p = spot(line()); return p && { page: p.page, part: Math.round(p.part * 1000) / 1000 }; };
    let shown = document.fullscreenElement; // entering or leaving full screen scrolls to the top by itself, before it says so: that is not reading
    const read = () => { if ((!compact && document.fullscreenElement !== shown) || (compact && Math.abs((box.current?.scrollTop ?? 0) - held.current) < 2)) return; const p = here(); if (!p) return; held.current = -1;
      newest.set(id, { ...p, at: newest.get(id)?.at }); setAt(p); clearTimeout(wait); wait = window.setTimeout(() => send(), 800);
    };
    const hidden = () => { if (document.visibilityState === "hidden" && wait) send(true); }, close = () => { if (wait) send(true); };
    const screen = () => { const p = newest.get(id); requestAnimationFrame(() => { if (p) go(p); shown = document.fullscreenElement; }); }; // full screen scrolls for itself, from its own top
    if (!opened.current) requestAnimationFrame(() => { opened.current = true; }); // the same file with a fresh link: the student is already reading
    if (!opened.current && from && (from.page > 1 || from.part >= 0.01)) requestAnimationFrame(() => { go(from); const p = here() ?? from; kept = p; setAt(p); setResumed(p); }); // a big screen may show the end of a short note before reaching the line: opening it is not reading, so the saved place stays
    document.addEventListener("scroll", read, { capture: true, passive: true }); document.addEventListener("fullscreenchange", screen); document.addEventListener("visibilitychange", hidden); window.addEventListener("pagehide", close);
    return () => { document.removeEventListener("scroll", read, true); document.removeEventListener("fullscreenchange", screen); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", close); if (wait) send(); };
  }, [box, doc, id, go, line, spot, compact, source]);

  return { at, resumed: resumed?.page === at.page && Math.abs(resumed.part - at.part) < 0.03, toStart: () => go({ page: 1, part: 0 }), hold };
}

const EDGE = 0.07; // a printed page keeps about this much of its width free beside the text
/** How much white to add at the right of a page whose text runs up to its edge, as a share of the width. 0 for a page with a margin of its own. */
function missingMargin(items: readonly unknown[], width: number) {
  let right = 0, left = width;
  for (const t of items as { str?: string; width: number; transform: number[] }[]) if (t.str?.trim() && !t.transform[1]) { right = Math.max(right, t.transform[4] + t.width); left = Math.min(left, t.transform[4]); }
  const want = Math.min(EDGE, Math.max(0.04, left / width)), has = (width - right) / width;
  return right && has < want - 0.005 ? Math.min(0.12, (want - has) / (1 - has)) : 0;
}

/** The size most of the words have, and how wide the text runs, in points. The first pages speak for the file: page 1 alone until pages 2 and 3 are here too. */
type Print = { body: number; wide: number; w: number; h: number };
async function printOf(doc: PDFDocumentProxy, pages: number): Promise<Print> {
  const sizes = new Map<number, number>(), first = (await doc.getPage(1)).getViewport({ scale: 1 }); let left = Infinity, right = 0;
  for (let n = 1; n <= Math.min(pages, doc.numPages); n++) for (const t of (await (await doc.getPage(n)).getTextContent()).items as { str?: string; width: number; transform: number[] }[]) {
    if (!t.str?.trim() || t.transform[1]) continue;
    const size = Math.round(Math.hypot(t.transform[2], t.transform[3]) * 2) / 2; sizes.set(size, (sizes.get(size) ?? 0) + t.str.length);
    left = Math.min(left, t.transform[4]); right = Math.max(right, t.transform[4] + t.width);
  }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 11;
  return { body, wide: right > left ? right - left + 2 * AIR : first.width, w: first.width, h: first.height };
}
const AIR = 10, SIDE = 10, LARGE = 18; // points left around the print; pixels beside the pages; the body text of a wide panel in pixels
/** Pixels per point at 100%: the body text is 15 px (14 on a phone) or larger, and larger only while the lines still fit. */
const readable = (p: Print, room: number) => Math.max((room < 480 ? 14 : 15) / p.body, Math.min(room / p.wide, LARGE / p.body));

/** The part of a page that has anything on it, as shares of the sheet. Found by looking at the drawn page, so pictures, lines and tables count like words. Left out is only what is one flat colour up to the edge: empty paper, and the ends of a coloured band that runs off the sheet. */
type Ink = { x0: number; y0: number; x1: number; y1: number };
async function inkOf(page: PDFPageProxy, base: PageViewport): Promise<Ink> {
  const vp = page.getViewport({ scale: Math.min(1, 1000 / base.width) }), c = document.createElement("canvas"), w = (c.width = Math.ceil(vp.width)), h = (c.height = Math.ceil(vp.height));
  const g = c.getContext("2d", { willReadFrequently: true })!; await page.render({ canvas: c, canvasContext: g, viewport: vp }).promise;
  const d = g.getImageData(0, 0, w, h).data, same = (i: number, k: number) => Math.abs(d[i] - d[k]) <= 2 && Math.abs(d[i + 1] - d[k + 1]) <= 2 && Math.abs(d[i + 2] - d[k + 2]) <= 2; let l = w, t = h, r = -1, b = -1;
  for (let y = 0; y < h; y++) {
    const from = y * w * 4, to = from + (w - 1) * 4; let x = 0, z = w - 1; while (x < w && same(from + x * 4, from)) x++;
    if (x === w) continue; // one colour from edge to edge
    while (same(from + z * 4, to)) z--;
    if (x < l) l = x; if (z > r) r = z; if (y < t) t = y; b = y;
  }
  if (r < 0) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  return { x0: Math.max(0, (l - AIR) / w), y0: Math.max(0, (t - AIR) / h), x1: Math.min(1, (r + 1 + AIR) / w), y1: Math.min(1, (b + 1 + AIR) / h) };
}

/** In-site PDF reader: pages drawn on demand from the original file, selectable text, no download control. */
export function PdfViewer({ file, aiLocked, source, start, compact, saved, onHighlight, onNote }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.414);
  const [error, setError] = useState(false), [lost, setLost] = useState(false), [again, setAgain] = useState(0);
  const [contents, setContents] = useState<Entry[]>([]);
  const [rail, setRail] = useState<HTMLElement | null>(null);
  const [print, setPrint] = useState<Print | null>(null), [room, setRoom] = useState(0), [zoom, setZoom] = useState(1);
  const [ask, setAsk] = useState<{ text: string; x: number; y: number } | null>(null);
  const { at, resumed, toStart, hold } = usePlace(box, doc, source, start, compact);

  const open = useRef<{ destroy: () => Promise<void> } | null>(null), parts = useRef<NoteFile | null>(null), link = useRef(file);
  useEffect(() => { link.current = file; parts.current?.fresh(file.url); }, [file]); // the same file with a new link: nothing on the screen moves
  useEffect(() => () => { void open.current?.destroy(); }, []);

  useEffect(() => {
    let live = true, task: { destroy: () => Promise<void> } | null = null;
    const renew = () => void fetch("/api/health", { cache: "no-store" }).then((r) => { if (r.ok && live) router.refresh(); }, () => null); // without a connection a refresh would replace the whole page by an error
    const from = new NoteFile(source.split(":")[1], link.current, renew, (yes) => { if (live) setLost(yes); }), size = from.length(); parts.current = from; // starts before the viewer itself is here
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const files = `/pdfjs/${pdfjs.version}`; // colour profiles, standard fonts, picture decoders and letter tables: without them a page is only close to the original (scripts/pdfjs-files.mjs)
        const range = new pdfjs.PDFDataRangeTransport(await size, null); if (!live) return;
        range.requestDataRange = (a: number, z: number) => { void from.read(a, z).then((x) => { if (live) range.onDataRange(a, x); }); };
        const t = pdfjs.getDocument({ range, disableAutoFetch: true, disableStream: true, rangeChunkSize: 256 * 1024, wasmUrl: `${files}/wasm/`, iccUrl: `${files}/iccs/`, standardFontDataUrl: `${files}/standard_fonts/`, cMapUrl: `${files}/cmaps/` }); task = t;
        const loaded = await t.promise;
        const first = await loaded.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        const type = compact ? await printOf(loaded, 1) : null;
        if (live) { setRatio(vp.height / vp.width); setPrint(type); setDoc(loaded); setError(false); const before = open.current; open.current = t; task = null; setTimeout(() => void before?.destroy(), 1000); } // the pages keep the old file until the new one is on the screen
        const target = document.getElementById("reader-contents");
        if (target && live) { const list = await contentsOf(loaded); if (live) { setContents(list); setRail(target); } }
        if (type && live) { const more = await printOf(loaded, 3); if (live && (more.body !== type.body || more.wide !== type.wide)) hold(() => setPrint(more)); }
      } catch { if (live && !open.current) setError(true); }
    })();
    return () => { live = false; from.close(); void task?.destroy(); };
  }, [file.name, source, compact, again, router, hold]);

  useEffect(() => {
    const el = box.current; if (!compact || !el) return;
    const watch = new ResizeObserver(() => { const w = el.clientWidth - 2 * SIDE; if (w > 0) hold(() => setRoom(w)); }); watch.observe(el); // full screen, a turned phone, the AI side panel
    return () => watch.disconnect();
  }, [compact, hold]);

  const marks = useRef(saved);
  useEffect(() => { marks.current = saved; if (box.current && saved) paint(box.current, saved); }, [saved]);
  useEffect(() => () => { if ("highlights" in CSS) CSS.highlights.delete("saved"); }, []);

  const words = () => { parts.current?.start(); if (box.current && marks.current) paint(box.current, marks.current); }; // the words of a page are there

  const half = onNote ? 170 : 90; // half the width of the bar
  useEffect(() => {
    const el = box.current; if (!el) return;
    const onUp = () => {
      if (source.startsWith("review:")) return; // a team reader: no highlights and no AI
      const sel = window.getSelection(); const text = sel?.toString().replace(/\s+/g, " ").trim() ?? "";
      if (!sel || !text || text.length < 3 || !el.contains(sel.anchorNode)) return setAsk(null);
      const r = sel.getRangeAt(0).getBoundingClientRect(), b = el.getBoundingClientRect();
      setAsk({ text: text.slice(0, 600), x: Math.min(Math.max(r.left - b.left + r.width / 2, half), b.width - half) + el.scrollLeft, y: r.top - b.top + el.scrollTop - 46 });
    };
    el.addEventListener("mouseup", onUp); el.addEventListener("touchend", onUp);
    return () => { el.removeEventListener("mouseup", onUp); el.removeEventListener("touchend", onUp); };
  }, [half, source]);

  const opening = !doc && (error || lost
    ? <div className="card empty"><h2>This file could not be opened</h2><p>Check your connection, then load it again.</p><button className="btn-primary" onClick={() => { setError(false); setLost(false); setAgain((x) => x + 1); router.refresh(); }}>Load again</button></div>
    : <div className="pdf-page loading" style={{ aspectRatio: `1 / ${ratio}` }} role="status"><p><i className="spin" />Opening the notes…</p></div>);
  const offline = doc && lost && <p className="pdf-lost" role="status">The connection is lost. Trying again…</p>;

  const askBar = ask && <div className="ask-bar" role="toolbar" aria-label="Selected text" style={{ left: ask.x, top: Math.max(ask.y, 0) }} onMouseDown={(e) => e.preventDefault()}>
      {onHighlight && <button type="button" onClick={() => { onHighlight(ask.text); setAsk(null); }}><Icon name="pen" size={16} />Highlight</button>}
      {onNote && <button type="button" onClick={() => { onNote(ask.text); setAsk(null); }}><Icon name="file" size={16} />Add note</button>}
      {aiLocked ? <a href="/plans" target={compact ? "_blank" : undefined}><Icon name="lock" size={15} />Ask AI is on paid plans</a>
        : <button type="button" onClick={() => { openTutor({ highlight: { text: ask.text, from: source } }); setAsk(null); }}><Icon name="bot" size={16} />Ask AI</button>}
      {onNote && <button type="button" aria-label="Copy the selected text" title="Copy" onClick={() => { navigator.clipboard?.writeText(ask.text); setAsk(null); }}><Icon name="copy" size={16} /></button>}
  </div>;
  const place = doc && (at.page > 1 || at.part >= 0.05) && <div className="read-place"><span role="status">{resumed && <b>You stopped here.</b>}<i> Page </i>{`${at.page} of ${doc.numPages}`}</span><button type="button" aria-label="Back to start" onClick={toStart}><Icon name="up" size={16} /><span><i>Back to </i>start</span></button></div>;
  if (compact) {
    const base = print && room ? readable(print, room) : 0, scale = base * zoom;
    /** From the whole page in view up to five times the readable size. */
    const to = (z: number) => { const el = box.current; if (!el || !print || !base) return; const least = Math.min(1, room / print.w / base, (el.clientHeight - 2 * SIDE) / print.h / base); setAsk(null); hold(() => setZoom(Math.min(5, Math.max(least, Math.abs(z - 1) < 0.04 ? 1 : z))), true); };
    const across = () => { const el = box.current; if (el && scale) { to((room / Math.max(...[...el.querySelectorAll<HTMLElement>(".pdf-page")].map((x) => x.offsetWidth / scale))) / base); el.scrollTo({ left: 0, behavior: "instant" }); } };
    /** A mouse pulls the page along from any spot without words, a picture for example. Words are selected as before; fingers and wheels scroll by themselves. */
    const pull = (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = e.currentTarget, on = e.target as HTMLElement; if (e.pointerType !== "mouse" || e.button || !on.closest(".pdf-page") || on.closest("button, .textLayer span")) return;
      const from = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop }, move = (m: PointerEvent) => el.scrollTo({ left: from.x - m.clientX, top: from.y - m.clientY, behavior: "instant" });
      const end = () => { el.classList.remove("pulled"); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); };
      el.classList.add("pulled"); getSelection()?.removeAllRanges(); setAsk(null); window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    };
    return (
      <>
        <div className="pdf-bar"><div>{place || (doc && <span>{doc.numPages === 1 ? "1 page" : `Page 1 of ${doc.numPages}`}</span>)}</div>
          <div className="pdf-zoom" role="group" aria-label="Zoom">
            <button type="button" aria-label="Zoom out" title="Zoom out" disabled={!base} onClick={() => to(zoom / 1.25)}><Icon name="minus" size={18} /></button>
            <button type="button" className="num" aria-label={`Zoom ${Math.round(zoom * 100)}%. Back to the readable size`} title="Back to the readable size" disabled={!base} onClick={() => to(1)}>{`${Math.round(zoom * 100)}%`}</button>
            <button type="button" aria-label="Zoom in" title="Zoom in" disabled={!base} onClick={() => to(zoom * 1.25)}><Icon name="plus" size={18} /></button>
            <button type="button" aria-label="Fit the width" title="Fit the width" disabled={!base} onClick={across}><Icon name="fitwidth" size={18} /></button></div></div>
        <div ref={box} className="pdf compact" tabIndex={0} role="region" aria-label="Pages of the note" onContextMenu={(e) => e.preventDefault()} onPointerDown={pull} onMouseDown={(e) => { if (e.currentTarget.classList.contains("pulled")) e.preventDefault(); }}>
          {opening || !(scale > 0) && <div className="pdf-page loading" style={{ aspectRatio: `1 / ${ratio}` }} role="status"><p><i className="spin" />Opening the notes…</p></div>}
          {doc && print && scale > 0 && Array.from({ length: doc.numPages }, (_, i) => <ZoomPage key={i} doc={doc} n={i + 1} scale={scale} most={room < 480 ? Infinity : room * zoom} guess={print} hold={hold} onText={words} />)}
          {askBar}
        </div>
        {offline}
      </>);
  }

  return (
    <div ref={box} className="pdf" onContextMenu={(e) => e.preventDefault()}>
      {rail && createPortal(contents.map((c, i) => <button key={i} type="button" className="rail-link" onClick={() => box.current?.querySelectorAll(".pdf-wrap")[c.page - 1]?.scrollIntoView({ behavior: "smooth", block: "start" })}>{c.title}</button>), rail)}
      {opening}
      {doc && Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} ratio={ratio} onText={words} />)}
      {place}
      {offline}
      {askBar}
    </div>
  );
}

const MOST = 16_000_000; // dots of one drawing: phones refuse larger ones

/** Dots of the screen per pixel of the page: more on a phone, with browser zoom, on another screen, and while two fingers enlarge the page. */
function useDots() {
  const [dots, setDots] = useState(1);
  useEffect(() => {
    let wait = 0, view = window.visualViewport; try { view = window.parent.visualViewport; } catch { /* the page around it is not ours */ } // two fingers enlarge the page around the Tutor panel
    const look = () => setDots((window.devicePixelRatio || 1) * (view?.scale ?? 1)), later = () => { clearTimeout(wait); wait = window.setTimeout(look, 200); };
    look(); window.addEventListener("resize", later); view?.addEventListener("resize", later);
    return () => { clearTimeout(wait); window.removeEventListener("resize", later); view?.removeEventListener("resize", later); };
  }, []);
  return dots;
}

/** The words of a page, to select and mark. Made outside the page and put in once they are ready: inside it the browser looks at every style again for each word, which froze a full page for ten seconds. */
async function wordsOf(words: Awaited<ReturnType<PDFPageProxy["getTextContent"]>>, viewport: PageViewport) {
  const { TextLayer } = await import("pdfjs-dist"), text = document.createElement("div"); text.className = "textLayer";
  await new TextLayer({ textContentSource: words, container: text, viewport }).render(); return text;
}

/** Draws a page dot for dot at this scale. The canvas is a whole number of dots, so nothing is stretched. */
function drawing(page: PDFPageProxy, scale: number, dots: number, el: HTMLElement) {
  const r = el.getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight; // two fingers enlarge only what is on the screen
  const vp = page.getViewport({ scale }), d = Math.min(seen ? dots : Math.min(dots, devicePixelRatio), Math.sqrt(MOST / (vp.width * vp.height))), canvas = document.createElement("canvas");
  canvas.width = Math.floor(vp.width * d); canvas.height = Math.floor(vp.height * d); canvas.style.width = `${canvas.width / d}px`; canvas.style.height = `${canvas.height / d}px`;
  return { canvas, d, job: page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp, transform: d !== 1 ? [d, 0, 0, d, 0, 0] : undefined }) };
}

/** A page of the Notes reader, as wide as its column. The words stay; the drawing is made again whenever the page gets wider or the screen shows more dots, and far away it gives its memory back. */
function Page({ doc, n, ratio, onText }: { doc: PDFDocumentProxy; n: number; ratio: number; onText: () => void }) {
  const ref = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), dots = useDots();
  const ready = useRef(onText); // stable: a new parent callback must not restart rendering
  useEffect(() => { ready.current = onText; }, [onText]);
  const [near, setNear] = useState(false), [width, setWidth] = useState(0), [size, setSize] = useState<{ w: number; h: number; share: number } | null>(null), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const scale = size && width ? (width * size.share) / size.w : 0;
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver((all) => setNear(all[all.length - 1].isIntersecting), { rootMargin: "800px 0px" }), wide = new ResizeObserver(() => setWidth(el.clientWidth)); io.observe(el); wide.observe(el); // full screen, a hidden side panel, the AI side panel
    return () => { io.disconnect(); wide.disconnect(); };
  }, []);

  useEffect(() => { // once: how large the page is, and its words
    const on = sheet.current; if (!near || size || !on) return;
    let off = false;
    (async () => {
      try {
        const page = await doc.getPage(n), base = page.getViewport({ scale: 1 }), words = await page.getTextContent(), text = await wordsOf(words, base); if (off) return;
        on.querySelector(".textLayer")?.remove(); on.append(text);
        setSize({ w: base.width, h: base.height, share: 1 - missingMargin(words.items, base.width) }); ready.current();
      } catch { if (!off) setFailed(true); }
    })();
    return () => { off = true; };
  }, [doc, n, near, size, attempt]);

  useEffect(() => {
    const el = ref.current, on = sheet.current; if (!el || !on) return;
    const old = on.querySelector("canvas");
    if (!near) { old?.remove(); return; }
    if (!scale) return;
    if (old) { old.style.width = "100%"; old.style.height = "100%"; } // stands in until the sharp one is ready
    let off = false, job: { cancel: () => void } | null = null;
    const wait = setTimeout(async () => {
      try {
        const page = await doc.getPage(n); if (off) return;
        const made = drawing(page, scale, dots, el);
        job = made.job; await made.job.promise; if (off) return;
        on.querySelector("canvas")?.remove(); on.prepend(made.canvas);
      } catch { if (!off) setFailed(true); }
    }, old ? 140 : 0);
    return () => { off = true; clearTimeout(wait); job?.cancel(); };
  }, [doc, n, near, scale, dots, attempt]);

  return (
    <figure className="pdf-wrap">
      <div ref={ref} className="pdf-page" style={{ aspectRatio: `1 / ${size && Math.abs(size.h / size.w - ratio) > 0.01 ? size.h / size.w : ratio}` }} aria-label={`Page ${n}`}>
        <div ref={sheet} className="pdf-sheet" style={size ? { width: size.w * scale, height: size.h * scale, "--total-scale-factor": scale } as CSSProperties : undefined} />
        {failed && <button className="btn-ghost pdf-retry" onClick={() => { setFailed(false); setAttempt((x) => x + 1); }}>{`Page ${n} did not load. Try again`}</button>}
      </div>
      <figcaption>{n}</figcaption>
    </figure>
  );
}

/** A page of the Tutor Mode panel at any zoom. On a computer 100% is never wider than the panel (`most`), so no line is cut; a phone is too narrow for a whole page and keeps the readable size. The drawing is made again for every zoom, so diagrams stay sharp; the empty paper around the print is not shown. */
function ZoomPage({ doc, n, scale: wanted, most, guess, hold, onText }: { doc: PDFDocumentProxy; n: number; scale: number; most: number; guess: Print; hold: (change: () => void) => void; onText: () => void }) {
  const ref = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), ready = useRef(onText);
  useEffect(() => { ready.current = onText; }, [onText]);
  const dots = useDots(), [near, setNear] = useState(false), [size, setSize] = useState<{ w: number; h: number; ink: Ink } | null>(null), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const { w, h } = size ?? guess, ink = size?.ink ?? { x0: 0, y0: 0, x1: 1, y1: 1 }, scale = Math.min(wanted, most / ((ink.x1 - ink.x0) * w));

  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver((all) => setNear(all[all.length - 1].isIntersecting), { root: el.closest(".pdf"), rootMargin: "800px 100%" }); io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current, on = sheet.current; if (!el || !on) return;
    const old = on.querySelector("canvas");
    if (!near) { old?.remove(); delete el.dataset.drawn; return; } // far away: its drawing gives the memory back
    if (old) { old.style.width = "100%"; old.style.height = "100%"; } // stands in until the sharp one is ready
    let off = false, job: { cancel: () => void; promise: Promise<void> } | null = null;
    const wait = setTimeout(async () => {
      try {
        const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
        if (!on.querySelector(".textLayer")) {
          const [found, words] = await Promise.all([inkOf(page, base), page.getTextContent()]), text = await wordsOf(words, base); if (off) return;
          on.append(text);
          hold(() => setSize({ w: base.width, h: base.height, ink: found }));
          ready.current();
        }
        const made = drawing(page, scale, dots, el); job = made.job; await job.promise;
        if (off) return;
        on.querySelector("canvas")?.remove(); on.prepend(made.canvas); el.dataset.drawn = String(Math.round(scale * made.d * 100) / 100);
      } catch { if (!off) setFailed(true); }
    }, old ? 140 : 0);
    return () => { off = true; clearTimeout(wait); job?.cancel(); };
  }, [doc, n, near, scale, dots, attempt, hold]);

  const px = (x: number) => Math.round(x * scale);
  return (
    <div ref={ref} className="pdf-page zoom" data-y0={ink.y0} data-y1={ink.y1} style={{ width: px((ink.x1 - ink.x0) * w), height: px((ink.y1 - ink.y0) * h) }} aria-label={`Page ${n}`}>
      <div ref={sheet} className="pdf-sheet" style={{ width: w * scale, height: h * scale, left: -px(ink.x0 * w), top: -px(ink.y0 * h), "--total-scale-factor": scale } as CSSProperties} />
      <i className="spin" aria-hidden="true" />
      {failed && <button className="btn-ghost pdf-retry" onClick={() => { setFailed(false); setAttempt((x) => x + 1); }}>{`Page ${n} did not load. Try again`}</button>}
    </div>);
}

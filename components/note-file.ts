import type { StoredFile } from "@/lib/r2";

const PART = 256 * 1024, RUN = 16, MOST = 4, QUIET = 400, KEEP = 12, CHECK = 600_000, GOOD = 1_800_000; // bytes of a part; parts of one background request; requests at once for waiting pages; ms without a waiting page before the rest goes on; notes kept on the device; ms after which an open note has its plan checked again, and after which nothing opens without that
type Bytes = Uint8Array<ArrayBuffer>;
/** A request for some parts in a row, and the part that is arriving. */
type Run = { at: number; end: number; stop: AbortController };

/**
 * The PDF of one note in the browser, in parts. What the page on the screen needs comes first; the rest follows as one stream in
 * the order of the file, which is the order of the pages (lib/pdf.ts), and makes way when a page waits. Parts stay in this website's
 * own cache, encrypted with a key that the server gives only after the plan check, so nothing in it can be read without a plan,
 * opened or sent. Another file version is another cache.
 */
export class NoteFile {
  private url: string; private since = Date.now(); private asked = 0; private closed = false; private reading = false; private size: number;
  private cache: Cache | null = null; private secret: CryptoKey | null = null; private ready: Promise<void>;
  private had = new Set<number>(); private memory = new Map<number, Bytes>(); // on the device; in this tab, until it is on the device
  private wanted = new Set<number>(); private waiting = new Map<number, { done: Promise<Bytes>; give: (x: Bytes) => void }>();
  private runs = new Set<Run>(); private rest: Run | null = null; private next = 0; private busy = 0; private timer = 0; private clock: number; private wake = new Set<() => void>();

  private check = () => { if (document.visibilityState === "visible" && Date.now() - this.since > CHECK) this.ask(); };
  private ask() { if (Date.now() - this.asked > 15_000) { this.asked = Date.now(); this.renew(); } }

  /** `renew`: a fresh link is needed, which the server gives after the plan check. `lost`: the parts stopped coming, or come again. */
  constructor(id: string, private file: StoredFile, private renew: () => void, private lost: (yes: boolean) => void) {
    this.url = file.url; this.size = file.size ?? 0; this.ready = this.prepare(`note ${id} `); this.clock = window.setInterval(this.check, 60_000); document.addEventListener("visibilitychange", this.check);
    if (this.size) { void this.part(Math.floor((this.size - 1) / PART)); void this.part(0); } // what every opening needs, while the viewer itself is still loading
  }

  private async prepare(mine: string) {
    try {
      const all = (await caches.keys()).filter((k) => k.startsWith("note ")), name = mine + this.file.name;
      await Promise.all([...all.filter((k) => k.startsWith(mine) && k !== name), ...all.filter((k) => !k.startsWith(mine)).slice(0, -KEEP)].map((k) => caches.delete(k)));
      this.secret = await crypto.subtle.importKey("raw", Uint8Array.from(atob(this.file.key), (c) => c.charCodeAt(0)), "AES-GCM", false, ["encrypt", "decrypt"]);
      const cache = await caches.open(name); for (const r of await cache.keys()) this.had.add(Number(r.url.split("/").pop()));
      this.size ||= Number(await (await cache.match("/note-part/size"))?.text()) || 0; this.cache = cache;
    } catch { this.had.clear(); } // a private window may refuse the cache: the parts stay in this tab
  }

  /** A page is on the screen: from now on the rest may come too. */
  start() { if (!this.reading) { this.reading = true; this.pump(); } }
  /** The same file with a new link. */
  fresh(url: string) { if (url === this.url) return; this.url = url; this.since = Date.now(); for (const go of this.wake) go(); }
  close() { this.closed = true; clearInterval(this.clock); document.removeEventListener("visibilitychange", this.check); clearTimeout(this.timer); for (const r of this.runs) r.stop.abort(); for (const go of this.wake) go(); }

  /** How long the file is. Files stored before the page-by-page layout do not say it in their name: the first answer does. */
  async length() { await this.ready; if (!this.size) await this.part(0); return this.size; }

  async read(from: number, to: number) {
    const first = Math.floor(from / PART), parts = await Promise.all(Array.from({ length: Math.ceil(to / PART) - first }, (_, i) => this.part(i + first))), out = new Uint8Array(to - from);
    parts.forEach((x, i) => { const at = (i + first) * PART - from; out.set(x.subarray(Math.max(0, -at), Math.min(x.length, to - (i + first) * PART)), Math.max(0, at)); }); return out;
  }

  private async part(i: number): Promise<Bytes> {
    await this.ready; while (!this.closed && Date.now() - this.since > GOOD) { this.ask(); await this.pause(5000); }
    const kept = this.memory.get(i) ?? (await this.stored(i)) ?? this.memory.get(i); if (kept) return kept;
    let w = this.waiting.get(i); if (w) return w.done;
    let give = (_: Bytes) => {}; const done = new Promise<Bytes>((yes) => { give = yes; }); this.waiting.set(i, (w = { done, give })); this.next = i + 1; this.busy = Date.now();
    const r = this.rest; if (r && !(i >= r.at && i <= r.at + 1 && i < r.end)) r.stop.abort(); // the line is for the page that waits, unless its part is just arriving
    if (![...this.runs].some((x) => !x.stop.signal.aborted && i >= x.at && i < x.end)) this.wanted.add(i);
    clearTimeout(this.timer); this.timer = window.setTimeout(() => this.pump()); return done; // parts asked for together go in one request
  }

  /** Waits, but not longer than until there is a new link or a connection again. */
  private pause(ms: number, signal?: AbortSignal) {
    return new Promise<void>((go) => { const on = () => { clearTimeout(t); this.wake.delete(on); removeEventListener("online", on); signal?.removeEventListener("abort", on); go(); }, t = setTimeout(on, ms); this.wake.add(on); addEventListener("online", on); signal?.addEventListener("abort", on); });
  }

  private async stored(i: number) {
    if (!this.had.has(i) || !this.cache) return null;
    try { const r = await this.cache.match(`/note-part/${i}`); if (r) return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: this.iv(i) }, this.secret!, await r.arrayBuffer())); } catch { /* damaged, or another key: fetched again */ }
    this.had.delete(i); return null;
  }
  private iv(i: number) { const v = new Uint8Array(12); new DataView(v.buffer).setUint32(0, i); return v; } // each part of a file version has one content and one number

  /** A part has arrived: to the page that waits for it, and onto the device. */
  private async keep(i: number, x: Bytes) {
    this.memory.set(i, x); this.wanted.delete(i); const w = this.waiting.get(i); if (w) { this.waiting.delete(i); this.busy = Date.now(); w.give(x); }
    try { await this.cache!.put(`/note-part/${i}`, new Response(await crypto.subtle.encrypt({ name: "AES-GCM", iv: this.iv(i) }, this.secret!, x))); this.had.add(i); this.memory.delete(i); } catch { /* no room on the device: it stays in this tab */ }
  }

  private pump() {
    if (this.closed) return;
    while (this.wanted.size && [...this.runs].filter((r) => r !== this.rest).length < MOST) { // the newest wish first: the page the student went to
      let at = [...this.wanted].pop()!, end = at + 1; while (this.wanted.has(at - 1)) at--; while (this.wanted.has(end)) end++;
      for (let k = at; k < end; k++) this.wanted.delete(k); void this.load({ at, end, stop: new AbortController() });
    }
    if (this.waiting.size || !this.reading || this.rest || !this.size) return;
    clearTimeout(this.timer); const wait = this.busy + QUIET - Date.now(); if (wait > 0) { this.timer = window.setTimeout(() => this.pump(), wait); return; } // a page asks for its things in steps
    const n = Math.ceil(this.size / PART), here = (k: number) => this.had.has(k) || this.memory.has(k); let at = this.next % n, seen = 0; while (seen < n && here(at)) { at = (at + 1) % n; seen++; } if (seen === n) return; // everything is here
    let end = at + 1; while (end < n && end < at + RUN && !here(end)) end++;
    void this.load((this.rest = { at, end, stop: new AbortController() }));
  }

  private async load(run: Run) {
    const { signal } = run.stop; this.runs.add(run);
    for (let n = 0; run.at < run.end && !this.closed && !signal.aborted; n++) {
      if (Date.now() - this.since > 270_000) { this.ask(); await this.pause(5000, signal); if (signal.aborted) break; } // a link lasts 5 minutes
      const still = new AbortController(), stop = () => still.abort(); let alarm = window.setTimeout(stop, 20_000); signal.addEventListener("abort", stop); // no byte for 20 seconds: asked again
      try {
        const r = await fetch(this.url, { headers: { Range: `bytes=${run.at * PART}-${run.end * PART - 1}` }, cache: "no-store", signal: still.signal }), size = Number(r.headers.get("content-range")?.split("/")[1]); if (r.status !== 206 || !size || !r.body) throw new Error();
        if (!this.size) { this.size = size; void this.cache?.put("/note-part/size", new Response(String(size))).catch(() => null); }
        if (n > 1) this.lost(false);
        const body = r.body.getReader(); let x = new Uint8Array(Math.min(PART, size - run.at * PART)), got = 0;
        for (;;) {
          const { done, value } = await body.read(); if (done) break; clearTimeout(alarm); alarm = window.setTimeout(stop, 20_000); n = 0;
          for (let used = 0; used < value.length; ) { const some = value.subarray(used, used + x.length - got); x.set(some, got); got += some.length; used += some.length; if (got === x.length) { const i = run.at++; void this.keep(i, x); got = 0; x = new Uint8Array(Math.max(1, Math.min(PART, size - run.at * PART))); } }
        }
        if (run.at * PART >= size) run.end = run.at;
        if (run.at < run.end) throw new Error();
      } catch {
        if (this.closed || signal.aborted) break; if (n === 1) this.lost(true);
        if (n > 1) this.ask(); // the storage does not tell the browser why it refuses
        await this.pause(Math.min(8000, 1000 * 2 ** n), signal);
      } finally { clearTimeout(alarm); signal.removeEventListener("abort", stop); }
    }
    this.runs.delete(run); if (this.rest === run) this.rest = null; for (const i of this.waiting.keys()) if (i >= run.at && i < run.end) this.wanted.add(i); this.pump(); // stopped on the way: a page may wait for what it left
  }
}

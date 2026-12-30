"use client";

import { useSyncExternalStore } from "react";

/** A bigger file goes up in parts beside its form: the host refuses a request over 4.5 MB. */
export const BIG = 2 * 1024 * 1024, MOST_BYTES = 40 * 1024 * 1024;
/** Small parts leave room between them, so other pages still open quickly on a slow line. */
const PART = 256 * 1024;

export type Ref = { id: string; n: number; name: string; type: string };
/** `note` is set when a form was sent before its file had arrived: the note the file belongs to. */
export type Upload = { file: File; ref: Ref; sent: number; state: "sending" | "sent" | "failed"; done: Promise<boolean>; again: () => Promise<boolean>; stop: () => void; note?: { id: string; title: string; submit: boolean } };

const uploads = new Set<Upload>(), listeners = new Set<() => void>(), NONE: Upload[] = [];
let shown = NONE; // a new list whenever something changed
const changed = () => { shown = [...uploads]; listeners.forEach((l) => l()); };
/** Every file on its way. It lives as long as the tab, so it goes on while the person opens other pages of the website. */
export const useUploads = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => shown, () => NONE);
export const noteChanged = (u: Upload, note: Upload["note"]) => { u.note = note; changed(); };
export const forget = (u: Upload) => { u.stop(); uploads.delete(u); changed(); };

const MB = (b: number) => (b / 1048576).toFixed(1);
export const progressOf = (u: Upload) => `${Math.floor((u.sent / u.file.size) * 100)}% (${MB(u.sent)} of ${MB(u.file.size)} MB)`;

/** Starts sending a file. A part that fails is tried again; what arrived is not sent twice. */
export function upload(file: File, to: string): Upload {
  const n = Math.ceil(file.size / PART), left = new Set(Array.from({ length: n }, (_, i) => i)), moved = new Array<number>(n).fill(0), open = new Set<XMLHttpRequest>(); let off = false;
  const send = (i: number) => new Promise<boolean>((done) => {
    const x = new XMLHttpRequest(); open.add(x); x.open("POST", `${to}?id=${u.ref.id}&n=${i}`); x.timeout = 120_000;
    x.upload.onprogress = (e) => { u.sent += e.loaded - moved[i]; moved[i] = e.loaded; changed(); };
    x.onloadend = () => { open.delete(x); const ok = x.status === 204, all = ok ? Math.min(PART, file.size - i * PART) : 0; u.sent += all - moved[i]; moved[i] = all; if (ok) left.delete(i); changed(); done(ok); };
    x.send(file.slice(i * PART, (i + 1) * PART));
  });
  const run = async () => {
    u.state = "sending"; changed();
    const todo = [...left]; let bad = false;
    const lane = async () => {
      for (let i = todo.shift(); i !== undefined && !bad && !off; i = todo.shift()) {
        const t = Date.now(); let ok = await send(i);
        for (let wait = 1000; !ok && !off && wait <= 8000; wait *= 2) { await new Promise((r) => setTimeout(r, wait)); ok = off || (await send(i)); }
        if (!ok) { bad = true; break; }
        if (Date.now() - t < 3000 && lanes.length < 8) lanes.push(lane()); // a fast line: the wait for the server's answer is the slow part, so more parts at once
      }
    }, lanes: Promise<void>[] = [lane(), lane()];
    for (let i = 0; i < lanes.length; i++) await lanes[i];
    u.state = left.size ? "failed" : "sent"; changed(); return !left.size;
  };
  const u: Upload = { file, ref: { id: crypto.randomUUID(), n, name: file.name, type: file.type }, sent: 0, state: "sending", done: Promise.resolve(false), again: () => (u.done = run()), stop: () => { off = true; open.forEach((x) => x.abort()); } };
  uploads.add(u); u.done = run(); return u;
}

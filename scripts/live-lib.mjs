// Shared helpers for live proofs: real Supabase + the running dev server. TEST accounts only.
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { env } from "./live-env.mjs";
import { SEED_TOPICS, TEST_ID } from "../lib/student/test-content.ts";
export { SEED_TOPICS };

export const BASE = process.env.BASE ?? "http://localhost:3000";
export const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const svc = createClient(URL_, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
/** ID for a topic of a live check: real students never see it. A topic made through the panel gets one before anything is in it. */
export const testId = () => TEST_ID + randomUUID().slice(8);
export const markTest = async (id) => { const to = testId(), { error } = await svc.from("topics").update({ id: to }).eq("id", id); if (error) throw new Error(error.message); return to; };
export const PASS = "TestPass-12345";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150";
// Repeated proof runs sign the same TEST accounts in many times: reset ONLY their rate-limit counters (0017).
for (const p of ["login:cme.seed.%", "login:cme.live.%", "login:cme.test.%"]) await svc.from("rate_hits").delete().like("key", p);

export let pass = 0, fail = 0;
export const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  — " + String(x).slice(0, 160) : ""}`); };
export const done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

const b32 = (s) => { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0"); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export const totp = (secret) => { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", b32(secret)).update(c).digest(); const o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0"); };

export async function mkUser(tag, role = "student") {
  const email = `cme.live.${tag}.${randomBytes(3).toString("hex")}@gmail.com`;
  const { data, error } = await svc.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: { name: `TEST ${tag}`, whatsapp: "03001234567", college: "Test College", university: "Test University", year: "1st Year" } });
  if (error) throw error;
  if (role !== "student") await svc.from("profiles").update({ role }).eq("id", data.user.id);
  return { id: data.user.id, email, role, secret: null };
}
/** Closes a TEST account for good: no password anyone knows, no sign-in, no rights in the database. */
export async function lockUser(id) {
  const a = await svc.auth.admin.updateUserById(id, { password: randomBytes(24).toString("base64url"), ban_duration: "876000h" }), b = await svc.from("profiles").update({ account_status: "suspended" }).eq("id", id);
  if (a.error || b.error) throw a.error ?? b.error;
}
/** An ordinary student (not a test address), as real students are: used where a check must see what they see. Removed by rmUser. */
export async function mkStudent(plan = "free") {
  const { data, error } = await svc.auth.admin.createUser({ email: `cme.shot.${randomBytes(3).toString("hex")}@gmail.com`, password: PASS, email_confirm: true, user_metadata: { name: "Sample Student", whatsapp: "03001234567", college: "Sample College", university: "Sample University", year: "1st Year" } });
  if (error) throw error; const u = { id: data.user.id, email: data.user.email };
  if (plan !== "free") { const s = await svc.from("subscriptions").insert({ student_id: u.id, plan, ends_at: new Date(Date.now() + 30 * 864e5).toISOString(), reason: "live check" }); if (s.error) throw s.error; }
  return u;
}
/** The AI passages of a note are made after the answer (they take seconds): waits for this many. */
export async function indexed(id, count) { let n = -1; for (let i = 0; i < 40 && n !== count; i++) { if (i) await new Promise((r) => setTimeout(r, 500)); n = (await svc.from("content_chunks").select("id", { count: "exact", head: true }).eq("source_id", id)).count; } return n === count; }
export const rmUser = async (u) => { const r = await svc.auth.admin.deleteUser(u.id); if (r.error) { await lockUser(u.id); console.log("note: test user kept because of the activity log, and locked:", u.email); } };

export class Session {
  constructor(user) { this.user = user; this.jar = {}; this.did = randomBytes(24).toString("hex"); }
  hdr() { return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; "); }
  eat(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === "" || /Max-Age=0/i.test(s)) delete this.jar[k]; else this.jar[k] = v; } }
  /** Sign in like the browser would (password, then TOTP when mfa=true) and register this device. */
  async signIn({ mfa = false, keep = false, phone = false } = {}) { // keep: the same device logs in again; phone: takes the phone place, the laptop stays signed in
    const store = {};
    const sb = createServerClient(URL_, ANON, { cookies: { getAll: () => Object.entries(store).map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach(({ name, value }) => { store[name] = value; }) } });
    const { error } = await sb.auth.signInWithPassword({ email: this.user.email, password: PASS });
    if (error) throw error;
    if (mfa) {
      let secret = this.user.secret, factorId = this.user.factorId;
      if (!secret) { const { data, error: e } = await sb.auth.mfa.enroll({ factorType: "totp" }); if (e) throw e; secret = data.totp.secret; factorId = data.id; this.user.secret = secret; this.user.factorId = factorId; }
      const { error: e2 } = await sb.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
      if (e2) throw e2;
    }
    Object.assign(this.jar, store, { cme_did: this.did });
    if (keep) return this;
    await svc.from("devices").update({ revoked_at: new Date().toISOString() }).eq("student_id", this.user.id).eq("device_class", phone ? "mobile" : "laptop").is("revoked_at", null);
    await svc.from("devices").insert({ student_id: this.user.id, device_class: phone ? "mobile" : "laptop", fingerprint_hash: createHash("sha256").update(this.did).digest("hex") });
    return this;
  }
  async get(path) { const r = await fetch(BASE + path, { headers: { cookie: this.hdr(), "user-agent": UA }, redirect: "manual" }); this.eat(r); return { status: r.status, loc: r.headers.get("location"), text: await r.text() }; }
  /** Submit the first <form> on `path` whose HTML contains `match`, with extra fields (File/Blob allowed). */
  async submit(path, match, fields = {}) {
    let form;
    for (let go = 0; go < 3 && !form; go++) { // opening the page again is safe (nothing was sent): covers a dropped connection
      const html = (await this.get(path)).text;
      form = [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => (match instanceof RegExp ? match.test(f) : f.includes(match)));
    }
    if (!form) return { status: 0, text: `form not found: ${match}`, loc: null };
    const fd = new FormData();
    for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)) fd.set(m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    for (const [k, v] of Object.entries(fields)) { if (Array.isArray(v)) v.forEach((x) => fd.append(k, x)); else fd.set(k, v); }
    const action = form.match(/action="([^"]*)"/)?.[1];
    const r = await fetch(BASE + (action && action.startsWith("/") ? action : path), { method: "POST", body: fd, headers: { cookie: this.hdr(), "user-agent": UA }, redirect: "manual" });
    this.eat(r); return { status: r.status, loc: r.headers.get("location"), text: await r.text() };
  }
}

/** The installed Chrome, driven without an extra dependency. `as(session)` signs the page in as that person. */
export async function openBrowser() {
  const { spawn } = await import("node:child_process"), { mkdtempSync, rmSync, writeFileSync } = await import("node:fs"), { tmpdir } = await import("node:os"), { join } = await import("node:path");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), dir = mkdtempSync(join(tmpdir(), "cme-live-"));
  const chrome = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", [...(process.env.HEADED ? ["--window-size=1460,1000"] : ["--headless=new"]), "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--disable-component-update", ...(process.env.NOQUIC ? ["--disable-quic"] : []), "--disable-background-networking", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((res, rej) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) res(m[0]); }); setTimeout(() => rej(new Error("chrome did not start")), 20000).unref(); });
  const ws = new WebSocket(url); await new Promise((x) => { ws.onopen = x; });
  let n = 0; const wait = new Map(), errors = [], dialogs = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); else if (m.method === "Page.javascriptDialogOpening") { dialogs.push(m.params.type); send("Page.handleJavaScriptDialog", { accept: true }); } else if (m.method === "Fetch.requestPaused") answer(m.params); };
  let S, file = null;
  /** Hands this browser a file made by the check in place of the stored one, in parts when it asks for parts. Nothing is written anywhere. */
  const answer = ({ requestId, request }) => {
    const part = /bytes=(\d+)-(\d*)/.exec(request.headers.Range ?? request.headers.range ?? ""), from = part ? Number(part[1]) : 0, to = part?.[2] ? Math.min(Number(part[2]), file.length - 1) : file.length - 1, ask = request.method === "OPTIONS";
    const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "range", "access-control-expose-headers": "accept-ranges, content-range, content-length", "accept-ranges": "bytes", "content-type": "application/pdf", "content-length": String(ask ? 0 : to - from + 1), ...(part && { "content-range": `bytes ${from}-${to}/${file.length}` }) };
    void send("Fetch.fulfillRequest", { requestId, responseCode: part ? 206 : 200, responseHeaders: Object.entries(h).map(([name, value]) => ({ name, value })), body: ask ? "" : file.subarray(from, to + 1).toString("base64") }).catch(() => null);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++n, t = setTimeout(() => rej(new Error(`no reply: ${method}`)), 60000); wait.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result); }); ws.send(JSON.stringify({ id, method, params, sessionId: S })); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }); S = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");
  const forget = () => send("Storage.clearDataForOrigin", { origin: new URL(BASE).origin, storageTypes: "cache_storage" }); // notes kept on the device
  const size = (width = 1440, height = 900, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }); await size();
  const motion = (value) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] }); await motion("no-preference"); // not what this computer happens to be set to
  const js = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}\n in ${expression.slice(0, 160)}`); return r.result.value; };
  const until = async (e, ms = 30000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await js(`!!(${e})`).catch(() => false)) return true; return false; };
  return {
    serve: async (urlPattern, bytes) => { file = bytes; await forget(); return send("Fetch.enable", { patterns: [{ urlPattern }] }); }, unserve: async () => { await forget(); return send("Fetch.disable"); },
    js, until, size, motion, sleep, errors, dialogs, send, text: () => js("document.querySelector('main').innerText"),
    as: async (who) => { await send("Network.clearBrowserCookies"); for (const [name, value] of Object.entries(who.jar)) await send("Network.setCookie", { name, value, url: BASE }); },
    open: async (p) => { await send("Page.navigate", { url: BASE + p }); const r = await until("document.readyState === 'complete' && document.querySelector('main') && !document.querySelector('.sk')"); await sleep(900); return r; }, // the page is live once React has taken over
    /** A real mouse click in the middle of an element, as a person does it (the page counts it as one). */
    click: async (sel) => { const p = await js(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); if (!p) return false; for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...p, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }); return true; },
    press: (t, root = "main") => js(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(`${root} button`)})].find((x) => x.innerText.trim().startsWith(${JSON.stringify(t)}) && !x.disabled); b?.click(); return !!b; })()`),
    fill: (sel, v) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : e.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`),
    file: async (sel, path) => { const { root } = await send("DOM.getDocument"), { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: sel }); await send("DOM.setFileInputFiles", { nodeId, files: [path] }); await sleep(200); },
    shot: async (path, whole) => { const h = whole ? Math.min(6000, await js("document.documentElement.scrollHeight")) : 0; const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 74, ...(whole && { captureBeyondViewport: true, clip: { x: 0, y: 0, width: await js("innerWidth"), height: h, scale: 1 } }) }); writeFileSync(path, Buffer.from(data, "base64")); },
    close: async () => { ws.close(); chrome.kill(); await sleep(700); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome still holds it */ } },
  };
}

// Shared helpers for live proofs: real Supabase + the running dev server. TEST accounts only.
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "./live-env.mjs";

export const BASE = process.env.BASE ?? "http://localhost:3000";
export const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const svc = createClient(URL_, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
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
export const rmUser = async (u) => { const r = await svc.auth.admin.deleteUser(u.id); if (r.error) { await lockUser(u.id); console.log("note: test user kept because of the activity log, and locked:", u.email); } };

export class Session {
  constructor(user) { this.user = user; this.jar = {}; this.did = randomBytes(24).toString("hex"); }
  hdr() { return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; "); }
  eat(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === "" || /Max-Age=0/i.test(s)) delete this.jar[k]; else this.jar[k] = v; } }
  /** Sign in like the browser would (password, then TOTP when mfa=true) and register this device. */
  async signIn({ mfa = false, keep = false } = {}) { // keep: the same device logs in again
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
    await svc.from("devices").update({ revoked_at: new Date().toISOString() }).eq("student_id", this.user.id).is("revoked_at", null);
    await svc.from("devices").insert({ student_id: this.user.id, device_class: "laptop", fingerprint_hash: createHash("sha256").update(this.did).digest("hex") });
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

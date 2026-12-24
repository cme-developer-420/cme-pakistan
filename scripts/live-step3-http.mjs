// Live Step 3 proof against the running dev server + real Supabase (TEST accounts only).
import { createClient } from "@supabase/supabase-js";
import { env } from "./live-env.mjs";
const BASE = process.env.BASE ?? "http://localhost:3000";
const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const EMAIL = "cme.test.free@gmail.com", PASS = "TestPass-12345";
const LAPTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150", PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile Safari", IPAD = "Mozilla/5.0 (iPad; CPU OS 17_0) Mobile Safari";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  — " + x : ""}`); };

class Jar { constructor(ua) { this.c = {}; this.ua = ua; }
  hdr() { return Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join("; "); }
  eat(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0|expires=Thu, 01 Jan 1970/i.test(s) || v === "") delete this.c[k]; else this.c[k] = v; } }
  async get(p) { const r = await fetch(BASE + p, { headers: { cookie: this.hdr(), "user-agent": this.ua }, redirect: "manual" }); this.eat(r); return r; }
  async login(extra = {}) {
    const page = await (await this.get("/login")).text();
    const fd = new FormData();
    for (const m of page.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\/>/g))
      fd.set(m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&")); fd.set("email", EMAIL); fd.set("password", PASS);
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    const r = await fetch(BASE + "/login", { method: "POST", body: fd, headers: { cookie: this.hdr(), "user-agent": this.ua }, redirect: "manual" });
    this.eat(r); return { status: r.status, loc: r.headers.get("location"), text: r.status === 200 ? await r.text() : "" };
  }
}
const loggedIn = async (j) => { const r = await j.get("/"); return r.status === 200; };

// Own TEST account only (created if missing); clean slate = only THIS account's devices revoked.
let uid = (await svc.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === EMAIL)?.id;
if (!uid) uid = (await svc.auth.admin.createUser({ email: EMAIL, password: PASS, email_confirm: true,
  user_metadata: { name: "TEST Free Student", whatsapp: "03001234567", college: "TEST College", university: "TEST University", year: "1st" } })).data.user.id;
await svc.from("devices").update({ revoked_at: new Date().toISOString() }).eq("student_id", uid).is("revoked_at", null);
await svc.from("rate_hits").delete().eq("key", `login:${EMAIL}`); // this TEST account's login counter only

const L1 = new Jar(LAPTOP);
let r = await L1.login();
ok("first laptop login ok", [200, 303, 307].includes(r.status) && r.loc === "/" || r.status === 303, `${r.status} ${r.loc}`);
ok("first laptop reaches dashboard", await loggedIn(L1));
const L2 = new Jar(LAPTOP);
r = await L2.login();
ok("second laptop refused with clear message", /already signed in on another laptop/.test(r.text), r.status);
ok("second laptop has no access", !(await loggedIn(L2)));
ok("a refused login does not sign the first laptop out", await loggedIn(L1));
const M1 = new Jar(PHONE);
r = await M1.login();
ok("one laptop + one mobile allowed (mobile login)", await loggedIn(M1));
const M2 = new Jar(IPAD);
r = await M2.login();
ok("second mobile/iPad refused", /another mobile\/iPad/.test(r.text) && !(await loggedIn(M2)));
r = await L2.login({ replace: "on" });
ok("sign-out-old-device flow: new laptop accepted", await loggedIn(L2));
ok("old laptop is signed out server-side", !(await loggedIn(L1)));
ok("the old laptop opening a page leaves the new laptop and the phone signed in", (await loggedIn(L2)) && (await loggedIn(M1)));
// Log out by the real button in Settings: this device only, and its cookie is worth nothing afterwards.
const copy = new Jar(PHONE); copy.c = { ...M1.c };
const page = await (await M1.get("/settings")).text(), form = [...page.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => /Log out of this/.test(f)), out = new FormData();
for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)) out.set(m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
const left = await fetch(BASE + "/settings", { method: "POST", body: out, headers: { cookie: M1.hdr(), "user-agent": PHONE }, redirect: "manual" }); M1.eat(left);
ok("Log out on the phone signs the phone out", /\/login/.test(left.headers.get("location") ?? "") && !(await loggedIn(M1)), left.status);
ok("a copy of the phone's old cookie no longer works", !(await loggedIn(copy)));
ok("the laptop stays signed in", await loggedIn(L2));
await M1.login(); ok("the phone can log in again", (await loggedIn(M1)) && (await loggedIn(L2)));
const { data: act } = await svc.from("devices").select("device_class").eq("student_id", uid).is("revoked_at", null);
ok("exactly 1 laptop + 1 mobile active in DB", act.length === 2 && new Set(act.map((d) => d.device_class)).size === 2, JSON.stringify(act));

// suspended
await svc.from("profiles").update({ account_status: "suspended" }).eq("id", uid);
ok("suspended account loses access immediately", !(await loggedIn(L2)));
const S = new Jar(LAPTOP); await svc.from("devices").update({ revoked_at: new Date().toISOString() }).eq("student_id", uid).is("revoked_at", null);
r = await S.login();
ok("suspended account cannot log in", /suspended/.test(r.text) && !(await loggedIn(S)));
await svc.from("profiles").update({ account_status: "active" }).eq("id", uid);

// plans
const P = new Jar(LAPTOP); await P.login();
const planText = async () => (await (await P.get("/")).text()).match(/(Free|Monthly|Yearly)(?:<!-- -->)? (?:plan|preview)/)?.[1];
ok("new user lands on Free preview", (await planText()) === "Free");
const { data: sub } = await svc.from("subscriptions").insert({ student_id: uid, plan: "monthly", ends_at: new Date(Date.now() + 30 * 864e5).toISOString() }).select("id").single();
ok("active monthly subscription -> Monthly (server-derived)", (await planText()) === "Monthly");
await svc.from("subscriptions").update({ starts_at: new Date(Date.now() - 40 * 864e5).toISOString(), ends_at: new Date(Date.now() - 864e5).toISOString() }).eq("id", sub.id);
ok("expired subscription -> back to Free automatically", (await planText()) === "Free");
const { data: still } = await svc.from("profiles").select("id").eq("id", uid);
ok("account/progress rows kept after expiry", still.length === 1);

// tamper with the real user JWT
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { data: sess } = await anon.auth.signInWithPassword({ email: EMAIL, password: PASS });
ok("browser-side sign-in yields a user JWT", !!sess?.session);
const t1 = await anon.from("subscriptions").insert({ student_id: uid, plan: "yearly", ends_at: new Date(Date.now() + 365 * 864e5).toISOString() });
ok("tamper: user cannot insert a yearly subscription", !!t1.error, t1.error?.message);
const t2 = await anon.from("profiles").update({ role: "superadmin" }).eq("id", uid);
ok("tamper: user cannot make themselves superadmin", !!t2.error, t2.error?.message);
const t3 = await anon.from("profiles").update({ account_status: "active", college: "Changed OK" }).eq("id", uid);
ok("tamper: user cannot touch account_status", !!t3.error);
const t4 = await anon.from("payments").insert({ student_id: uid, plan: "yearly", amount_pkr: 1500, method: "bank", transaction_id: "FAKE-TXN-1", status: "verified" });
ok("tamper: user cannot create a verified payment", !!t4.error, t4.error?.message);
const { data: plan } = await anon.rpc("my_plan");
ok("my_plan() still Free after tamper attempts", plan === "free", String(plan));
const { data: mc } = await anon.from("mcqs").select("id");
const previewIds = new Set(((await svc.from("free_preview").select("item_id").eq("kind", "mcq")).data ?? []).map((x) => x.item_id));
ok("free user (direct API) lists only free-preview MCQs", Array.isArray(mc) && mc.every((m) => previewIds.has(m.id)), `${mc?.length} visible, ${previewIds.size} in preview`);
const adminPage = await P.get("/admin");
ok("signed-in student hitting /admin gets nothing (no admin yet: 404)", adminPage.status === 404 || adminPage.status >= 300);

// Rate limit (0017, live): an email already at 10 login attempts in this 15-minute window is refused
// before Supabase is asked. The counter is pre-filled so no real failed logins are sent.
const win = new Date(Math.floor(Date.now() / 900_000) * 900_000).toISOString();
await svc.from("rate_hits").upsert({ key: `login:${EMAIL}`, window_start: win, hits: 10 });
const RL = new Jar(LAPTOP);
r = await RL.login();
ok("11th login attempt in 15 minutes is refused with a clear message", /Too many login attempts/.test(r.text) && !(await loggedIn(RL)), r.status);
await svc.from("rate_hits").delete().eq("key", `login:${EMAIL}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// The admin area seen from outside: signed out, a free student, a paid student and a team account without its MFA code.
// Opens every /admin address, replays real admin forms with their cookies, asks Supabase directly, and reads the public scripts for secrets.
//   node scripts/live-outsider.mjs            BASE=https://... checks the live site
// TEST accounts and TEST rows only, all deleted again.
import { createClient } from "@supabase/supabase-js";
import { env } from "./live-env.mjs";
import { ANON, BASE, PASS, Session, URL_, done, mkUser, ok, rmUser, svc, totp } from "./live-lib.mjs";

const NIL = "00000000-0000-4000-8000-000000000000", users = [], made = {};
const PATHS = ["/admin", "/admin/", "/admin/content", "/admin/content/mcqs", "/admin/content/mcqs/new", "/admin/content/mcqs/import", `/admin/content/mcqs/${NIL}`, "/admin/content/notes", "/admin/content/notes/new", "/admin/content/flashcards", "/admin/content/flashcards/new", "/admin/content/mocks", "/admin/content/preview", "/admin/content/removed", "/admin/check", `/admin/check/note/${NIL}`, "/admin/students", `/admin/students/${NIL}`, "/admin/students/export", "/admin/students?tab=payments", "/admin/students?tab=promo", `/admin/students/payments/${NIL}`, "/admin/settings", "/admin/mfa", "/admin/anything"];
const HINT = /Check (&amp;|&|\\u0026) Publish|What needs attention|authenticator|service.role|Team area|waiting for checking|transaction|superadmin|reviewer|"\/admin\/|app\/admin|\(panel\)|R2|Supabase|stack|at async/i;
const same = (t) => t.replace(/not-a-page-[a-z]+|\/admin[^"\\<?\s]*/g, "PATH").replace(/nonce="[^"]*"/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/\?dpl=[^"&\\]*/g, "").replace(/self\.__next_f\.push[\s\S]*?<\/script>/g, "").replace(/<div hidden[^>]*>|<\/div>/g, "");
const scripts = (t) => [...new Set([...t.matchAll(/\/_next\/static\/[^"\\?\s)]+/g)].map((m) => m[0]))].sort();
const visible = (t) => t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const rsc = async (s, p) => { const r = await fetch(BASE + p, { headers: { cookie: s.hdr(), rsc: "1", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/150" }, redirect: "manual" }); return { status: r.status, loc: r.headers.get("location"), text: await r.text(), head: [...r.headers].map((h) => h.join(": ")).join("\n") }; };

try {
  const [free, paid, author, boss] = await Promise.all([mkUser("outfree"), mkUser("outpaid"), mkUser("outauthor", "author"), mkUser("outboss", "superadmin")]); users.push(free, paid, author, boss);
  await svc.from("subscriptions").insert({ student_id: paid.id, plan: "yearly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "TEST live-outsider" });
  const N = new Session({ email: "none" });
  const [F, P, half, B] = await Promise.all([new Session(free).signIn(), new Session(paid).signIn(), new Session(author).signIn(), new Session(boss).signIn({ mfa: true })]);

  // ---- every address ----
  const all = async (s) => Object.fromEntries(await Promise.all(PATHS.map(async (p) => [p, await s.get(p)])));
  const out = await all(N), wrong = Object.entries(out).filter(([, r]) => !(r.status >= 300 && r.status < 400 && /\/login$/.test(r.loc ?? "")) && !(r.status === 308 && r.loc === "/admin"));
  ok(`signed out: all ${PATHS.length} admin addresses answer only "go to login"`, !wrong.length && Object.values(out).every((r) => !HINT.test(r.text)), wrong.map(([p, r]) => `${p} ${r.status} ${r.loc}`).join(" "));
  const other = await N.get("/not-a-page-out"); ok("signed out: a wrong address gives exactly the same answer, so nothing says /admin exists", other.status === out["/admin"].status && other.loc === out["/admin"].loc, `${other.status} ${other.loc}`);
  for (const [who, s] of [["free student", F], ["paid student", P]]) {
    const r = await all(s), miss = await s.get("/not-a-page-in"), bad = Object.entries(r).filter(([p, x]) => x.status !== 404 && !(p === "/admin/" && x.status === 308));
    ok(`${who}: all ${PATHS.length} admin addresses are "not found" (404)`, !bad.length, bad.map(([p, x]) => `${p} ${x.status} ${x.loc}`).join(" "));
    const pages = Object.entries(r).filter(([, x]) => x.status === 404), diff = pages.filter(([, x]) => same(x.text) !== same(miss.text) || visible(x.text) !== visible(miss.text) || scripts(x.text).join() !== scripts(miss.text).join());
    ok(`${who}: that page is the same page as for any wrong address: same words, same markup, same scripts`, !diff.length && miss.status === 404, diff.map(([p, x]) => `${p} ${x.text.length}/${miss.text.length} +${scripts(x.text).filter((f) => !scripts(miss.text).includes(f))}`).join(" ").slice(0, 300));
    const leak = pages.filter(([, x]) => HINT.test(x.text)); ok(`${who}: no admin word, name or address in the page source or its data`, !leak.length, leak.map(([p, x]) => `${p}: ${x.text.match(HINT)[0]}`).join(" "));
    const d = await rsc(s, "/admin/students"); ok(`${who}: the page data request says nothing either`, d.status !== 200 && !HINT.test(d.text) && !/admin|author|reviewer|mfa/i.test(d.head), `${d.status} ${d.text.match(HINT)?.[0] ?? ""}`);
    made[who] = visible(r["/admin"].text).slice(0, 160);
  }
  const h = await all(half), open = Object.entries(h).filter(([p, r]) => r.status === 200 && p !== "/admin/mfa"); ok("team account without its MFA code: no admin page opens, only the code page", !open.length && h["/admin/mfa"].status === 200 && !/What needs attention/.test(h["/admin/mfa"].text), open.map(([p]) => p).join(" "));

  // ---- real admin forms, replayed with an outsider's cookies ----
  const subject = (await svc.from("subjects").select("id").eq("title", "Physiology").limit(1).single()).data.id;
  const topic = (await svc.from("topics").insert({ subject_id: subject, title: "TEST topic outsider", position: 990 }).select("id").single()).data.id; made.topic = topic;
  const grab = async (path, match) => { const form = [...(await B.get(path)).text.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => (match instanceof RegExp ? match.test(f) : f.includes(match))); if (!form) throw new Error(`admin form not found: ${path} ${match}`); return [...form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)].map((m) => [m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&")]); };
  const FORMS = [
    ["rename a topic", "/admin/content", 'aria-label="Name of TEST topic outsider"', { title: "TEST topic HACKED", status: "hidden" }],
    ["add a topic", "/admin/content", 'placeholder="Name of the new topic"', { level: "topic", parent_id: subject, title: "TEST topic HACKED" }],
    ["delete a topic", "/admin/content", new RegExp(`value="${topic}"[^>]*>(?:<!--[^>]*-->)*<button[^>]*btn-danger`), {}],
    ["give a plan", `/admin/students/${free.id}`, 'name="days"', { plan: "yearly", days: "365", reason: "TEST hacked" }],
    ["change settings", "/admin/settings", 'name="contact_number"', { contact_number: "HACKED", bank_details: "HACKED", easypaisa_details: "HACKED" }],
  ];
  const state = async () => JSON.stringify([(await svc.from("topics").select("id,title,status").like("title", "TEST topic%").order("id")).data, (await svc.from("subscriptions").select("plan").eq("student_id", free.id)).data, (await svc.from("site_settings").select("key,value").order("key")).data]);
  const was = await state(), said = []; let now; // run it without the payment, promo or 4a suites beside it: they change settings too
  for (const [name, path, match, fields] of FORMS) { const hidden = await grab(path, match);
    await Promise.all([["signed out", N], ["free", F], ["paid", P], ["team without MFA", half]].map(async ([who, s]) => { for (const to of [path, "/", "/settings"]) {
      const fd = new FormData(); hidden.forEach(([k, v]) => fd.append(k, v)); Object.entries(fields).forEach(([k, v]) => fd.set(k, v));
      const r = await fetch(BASE + to, { method: "POST", body: fd, headers: { cookie: s.hdr(), "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/150" }, redirect: "manual" }), t = await r.text(); s.eat(r);
      if (who !== "team without MFA" && /What needs attention|TEST topic HACKED|Check &amp; Publish/.test(t)) said.push(`${who} ${name} ${to}`);
    } })); }
  ok(`${FORMS.length} real admin forms sent by 4 outsiders to 3 addresses each: nothing changed`, (now = await state()) === was, now === was ? "" : now.split("},{").filter((x) => !was.includes(x)).join(" | ")); ok("and none of the answers carries admin content", !said.length, said.join(" "));
  const direct = await B.submit("/admin/content", 'aria-label="Name of TEST topic outsider"', { title: "TEST topic outsider 2", status: "active" }); ok("control: the same form does work for the admin", (await svc.from("topics").select("title").eq("id", topic).single()).data?.title === "TEST topic outsider 2", direct.status);

  // ---- Supabase asked directly, past the website ----
  const api = async (u, code) => { const sb = createClient(URL_, ANON, { auth: { persistSession: false } }); if (u) { const { error } = await sb.auth.signInWithPassword({ email: u.email, password: PASS }); if (error) throw error; if (code) await sb.auth.mfa.challengeAndVerify({ factorId: u.factorId, code: totp(u.secret) }); } return sb; };
  const CLOSED = ["payments", "promo_codes", "audit_log", "content_edits", "import_batches", "support_notes", "ops_log", "rate_hits", "ai_cache", "ai_usage", "content_chunks", "flashcards", "textbook_chapters", "chapter_topics", "devices", "subscriptions", "attempts", "quiz_sessions", "highlights", "own_notes", "content_reports"];
  const mine = { devices: 1, subscriptions: 1 };
  for (const [who, u] of [["signed out", null], ["free", free], ["paid", paid], ["team without MFA", author]]) {
    const sb = await api(u), seen = [];
    await Promise.all(CLOSED.map(async (t) => { const { data } = await sb.from(t).select("*").limit(50); const foreign = (data ?? []).filter((x) => !(mine[t] && u && x.student_id === u.id)); if (foreign.length) seen.push(`${t}:${foreign.length}`); }));
    const { data: people } = await sb.from("profiles").select("id"); if ((people ?? []).some((x) => x.id !== u?.id)) seen.push("profiles");
    ok(`${who}, direct to the database: no other person's row and no team table`, !seen.length, seen.join(" "));
    const keys = await sb.from("mcq_options").select("is_correct").limit(1), why = await sb.from("mcq_options").select("explanation").limit(1), text = await sb.from("notes").select("extracted_text").limit(1), file = await sb.from("notes").select("r2_key").limit(1), shot = await sb.from("payments").select("screenshot_r2_key").limit(1);
    ok(`${who}: answer keys, explanations, note text, file names and screenshots are not readable`, [keys, why, text, file, shot].every((x) => x.error || !x.data?.length), [keys, why, text, file, shot].map((x) => x.error?.code ?? x.data?.length).join(" "));
    const hidden = await sb.from("site_settings").select("key,updated_by").limit(1), s = (await sb.from("site_settings").select("key")).data ?? []; ok(`${who}: settings show at most the public ones`, !!hidden.error && s.every((x) => ["contact_number", "contact_hours", "contact_reply", "bank_details", "easypaisa_details", "flashcard_new_per_day"].includes(x.key)), s.map((x) => x.key).join(" "));
    const w = await Promise.all([sb.from("profiles").update({ role: "superadmin" }).eq("id", u?.id ?? NIL).select("id"), sb.from("topics").insert({ subject_id: subject, title: "TEST topic HACKED", position: 1 }), sb.from("subscriptions").insert({ student_id: u?.id ?? NIL, plan: "yearly" }), sb.from("notes").update({ status: "published" }).neq("id", NIL).select("id"), sb.from("site_settings").update({ value: "HACKED" }).eq("key", "bank_details").select("key"),
      ...[["verify_payment", { p_payment: NIL, p_admin: NIL, p_retention_days: 1 }], ["admin_students", {}], ["set_free_preview", { mcq_ids: [], note_ids: [] }], ["ai_retrieve", { p_terms: "test", p_embedding: null, p_topic: null }], ["ai_refund", { p_student: NIL, p_feature: "tutor" }]].map(([f, a]) => sb.rpc(f, a))]);
    ok(`${who}: no write and no team function works`, w.every((x) => x.error || !x.data?.length), w.map((x) => x.error?.code ?? "OPEN").join(" "));
  }

  // ---- no forgotten TEST account opens the team area ----
  const accounts = (await svc.auth.admin.listUsers({ perPage: 1000 })).data.users.filter((u) => /^cme\.(live|seed|shot|test)\./.test(u.email) && !users.some((x) => x.id === u.id)), team = (await svc.from("profiles").select("id").neq("role", "student").eq("account_status", "active")).data.map((x) => x.id);
  const loose = accounts.filter((u) => team.includes(u.id) || (/^cme\.live\./.test(u.email) && !u.banned_until)); ok("no left-over TEST account has team rights or can sign in", !loose.length, loose.map((u) => u.email.split("@")[0]).join(" "));

  // ---- what the browser is given ----
  const student = await Promise.all(["/", "/notes", "/quiz-builder", "/planner/new", "/mocks", "/qbank", "/analytics", "/bookmarks", "/plans", "/settings"].map((p) => P.get(p))), adminPages = await Promise.all(["/admin", "/admin/content", "/admin/settings", "/admin/students"].map((p) => B.get(p)));
  const files = [...new Set([...student, ...adminPages, await N.get("/welcome"), await N.get("/login")].flatMap((r) => scripts(r.text)).filter((f) => f.endsWith(".js")))];
  const got = await Promise.all(files.map(async (f) => { const r = await fetch(BASE + f); return { ok: r.ok, text: await r.text() }; })), js = got.map((x) => x.text), secret = Object.entries(env).filter(([k, v]) => !k.startsWith("NEXT_PUBLIC_") && /KEY|SECRET|TOKEN|ACCOUNT_ID|PASSWORD/.test(k) && String(v).length > 11);
  const found = secret.filter(([, v]) => js.some((t) => t.includes(v)) || [...student, ...adminPages].some((r) => r.text.includes(v))).map(([k]) => k);
  ok(`no secret key in ${files.length} public scripts or in any page (${secret.length} keys looked for)`, files.length > 5 && got.every((x) => x.ok) && secret.length > 3 && !found.length, `${found.join(" ")} ${got.filter((x) => !x.ok).length} not read, ${Math.round(js.join("").length / 1024)} KB read`);
  ok("no service-role token of any kind in the scripts", !js.some((t) => /sb_secret_|service_role/.test(t) || [...t.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\./g)].some((m) => Buffer.from(m[1], "base64url").toString().includes("service_role"))));
  const maps = await Promise.all(files.slice(0, 6).map(async (f) => (await fetch(BASE + f + ".map")).status)); if (!/localhost/.test(BASE)) ok("source maps are not served", maps.every((x) => x === 404 || x === 403), maps.join(" "));
  const sFiles = new Set(student.flatMap((r) => scripts(r.text))), adminOnly = files.filter((f) => !sFiles.has(f)); ok("student pages never load or name an admin script", !student.some((r) => /href="\/admin|app\/admin/.test(r.text)), `${adminOnly.length} admin-side scripts are only named on admin pages`);
  const c = await N.get("/api/cron/cleanup"); ok("the cleanup address refuses without its secret", c.status === 401 || c.status === 403 || c.status === 404, `${c.status} ${c.text.slice(0, 60)}`);
  const hl = await N.get("/api/health"); ok("the health address gives no names, keys or errors", !/key|secret|supabase\.co|cloudflarestorage|error:/i.test(hl.text), hl.text.slice(0, 120));
  console.log(`\nWhat they see at /admin\n  signed out: ${out["/admin"].status} to ${out["/admin"].loc}\n  free student: ${made["free student"]}\n  paid student: ${made["paid student"]}`);
} catch (e) { ok("the run reached its end", false, e.stack); } finally {
  await svc.from("topics").delete().like("title", "TEST topic outsider%"); await svc.from("topics").delete().like("title", "TEST topic HACKED%"); await svc.from("site_settings").update({ updated_by: null }).in("updated_by", users.map((u) => u.id));
  for (const u of users) await rmUser(u);
}
done();

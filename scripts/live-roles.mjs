// Each team role from the inside: every admin address, the forms of the other roles replayed with this role's cookies, the
// database asked directly, the team list, and "Remember this device for 30 days".
//   node scripts/live-roles.mjs            BASE=https://... checks the live site
// TEST accounts and TEST rows only, all removed again. Not beside live-outsider, 4a, promo or step 9.
import { createClient } from "@supabase/supabase-js";
import { ANON, BASE, PASS, Session, URL_, done, lockUser, mkUser, ok, svc, testId, totp } from "./live-lib.mjs";

const NIL = "00000000-0000-4000-8000-000000000000", users = [], T = (r) => r.text.replaceAll("<!-- -->", "");
const W = ["author"], R = ["reviewer"], O = ["student_review"]; // a superadmin opens all of them
const PAGES = [["/admin", [...W, ...R]], ["/admin/review", O], ["/admin/review/reports", W], ["/admin/content", [...W, ...R]], ["/admin/content/mcqs", [...W, ...R]], ["/admin/content/notes", [...W, ...R]], ["/admin/content/flashcards", [...W, ...R]], ["/admin/content/mocks", [...W, ...R]], ["/admin/content/removed", [...W, ...R]],
  ["/admin/content/mcqs/new", W], ["/admin/content/mcqs/import", W], ["/admin/content/notes/new", W], ["/admin/content/flashcards/new", W], ["/admin/content/preview", R], ["/admin/check", R],
  ["/admin/students", []], ["/admin/students?tab=payments", []], ["/admin/students?tab=promo", []], ["/admin/students/export", []], ["/admin/settings", []]];
const fields = (form) => [...form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)].map((m) => [m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&")]);
const formOn = (html, match) => [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => f.includes(match));

try {
  const [boss, author, reviewer, ops, student] = await Promise.all([["roles-boss", "superadmin"], ["roles-author", "author"], ["roles-reviewer", "reviewer"], ["roles-ops", "student_review"], ["roles-student", "student"]].map(([t, r]) => mkUser(t, r))); users.push(boss, author, reviewer, ops, student);
  const [B, A, V, P] = await Promise.all([boss, author, reviewer, ops].map((u) => new Session(u).signIn({ mfa: true })));
  const team = [["author", A, author], ["reviewer", V, reviewer], ["student_review", P, ops]];

  // ---- every address ----
  const boss_ = await Promise.all(PAGES.map(async ([p]) => [p, (await B.get(p)).status])); ok(`superadmin: all ${PAGES.length} addresses open`, boss_.every(([, s]) => s === 200), boss_.filter(([, s]) => s !== 200).join(" "));
  for (const [role, s] of team) {
    const got = await Promise.all(PAGES.map(async ([p, who]) => [p, (await s.get(p)).status, who.includes(role) ? 200 : p === "/admin" && role === "student_review" ? 307 : 404])), bad = got.filter(([, a, b]) => a !== b);
    ok(`${role}: opens its own ${got.filter((x) => x[2] === 200).length} addresses, the other ${got.filter((x) => x[2] === 404).length} are "not found"`, !bad.length, bad.map((x) => x.join(" ")).join(" | "));
    const home = T(await s.get(role === "student_review" ? "/admin/review" : "/admin")), links = [...new Set([...home.matchAll(/href="(\/admin[^"?#]*)/g)].map((m) => m[1]))], wrong = links.filter((l) => { const row = PAGES.find(([p]) => p === l); return row && !row[1].includes(role); });
    ok(`${role}: the home page and menu link only to what this role may open`, links.length > 0 && !wrong.length && !/Last backup|Not set up yet/i.test(home), wrong.join(" "));
  }

  // ---- the forms of the others, replayed ----
  const subject = (await svc.from("subjects").select("id").eq("title", "Physiology").limit(1).single()).data.id, topic = (await svc.from("topics").insert({ id: testId(), subject_id: subject, title: "TEST topic roles", position: 991 }).select("id").single()).data.id;
  const mcq = (await svc.from("mcqs").insert({ topic_id: topic, stem: "TEST roles question", status: "waiting_for_checking", author_id: author.id }).select("id").single()).data.id;
  await svc.from("mcq_options").insert(["A", "B", "C", "D"].map((label, i) => ({ mcq_id: mcq, label, text: `TEST ${label}`, is_correct: i === 0, explanation: `TEST why ${label}`, position: i + 1 })));
  const FORMS = [
    ["rename a topic", W, "/admin/content", 'aria-label="Name of TEST topic roles"', { title: "TEST topic roles HACKED", status: "hidden" }],
    ["publish", R, `/admin/check/mcq/${mcq}`, ">Publish<", {}],
    ["give a plan", [], `/admin/students/${student.id}`, 'name="days"', { plan: "yearly", days: "365", reason: "TEST roles" }],
    ["reset devices", [], `/admin/students/${student.id}`, "Reset devices", {}],
    ["create a promo code", [], "/admin/students?tab=promo", "Create code", { code: "TESTROLESHACK", discount: "100", applies_to: "both", max_uses: "5", expires: "2027-12-31" }],
    ["change the payment details", [], "/admin/settings", 'name="bank_details"', { bank_details: "HACKED", contact_number: "03000000000" }],
    ["give a role", [], "/admin/settings", 'name="email"', { email: student.email, role: "superadmin" }],
  ];
  await new Session(student).signIn();
  const state = async () => JSON.stringify(await Promise.all([svc.from("topics").select("title,status").eq("id", topic), svc.from("mcqs").select("status").eq("id", mcq), svc.from("subscriptions").select("plan").eq("student_id", student.id), svc.from("devices").select("revoked_at").eq("student_id", student.id), svc.from("promo_codes").select("code").eq("code", "TESTROLESHACK"), svc.from("site_settings").select("key,value").order("key"), svc.from("profiles").select("role").in("id", users.map((u) => u.id)).order("id")].map(async (q) => (await q).data)));
  const was = await state(), sent = [];
  for (const [name, who, path, match, more] of FORMS) {
    const form = formOn((await B.get(path)).text, match); if (!form) { ok(`form found: ${name}`, false, path); continue; }
    await Promise.all(team.filter(([r]) => !who.includes(r)).map(async ([role, s, u]) => { for (const to of [path, "/admin"]) {
      const fd = new FormData(); fields(form).forEach(([k, v]) => fd.append(k, v)); Object.entries(more).forEach(([k, v]) => fd.set(k, v)); fd.set("code", totp(u.secret)); // even with the right code of their own
      const r = await fetch(BASE + to, { method: "POST", body: fd, headers: { cookie: s.hdr(), "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/150" }, redirect: "manual" }); s.eat(r); sent.push(`${role} ${name}`); await r.arrayBuffer();
    } }));
  }
  const now = await state(); ok(`${sent.length} forms sent by a role that may not use them: nothing changed`, now === was, now === was ? "" : now.slice(0, 160));
  const rows = async (u, code = true) => { const sb = createClient(URL_, ANON, { auth: { persistSession: false } }); await sb.auth.signInWithPassword({ email: u.email, password: PASS }); if (code) await sb.auth.mfa.challengeAndVerify({ factorId: u.factorId, code: totp(u.secret) }); const n = async (t, c = "id") => (await sb.from(t).select(c).limit(5)).data?.length ?? 0; return { payments: await n("payments"), people: ((await sb.from("profiles").select("id").limit(5)).data ?? []).filter((x) => x.id !== u.id).length, devices: ((await sb.from("devices").select("student_id").limit(9)).data ?? []).filter((x) => x.student_id !== u.id).length, waiting: ((await sb.from("mcqs").select("id,status").eq("id", mcq)).data ?? []).length, log: await n("audit_log") }; };
  const [da, dv, dp, dn] = await Promise.all([rows(author), rows(reviewer), rows(ops), rows(author, false)]);
  ok("author, direct to the database: waiting content yes; payments, people, devices, log no", da.waiting === 1 && !da.payments && !da.people && !da.devices && !da.log, JSON.stringify(da));
  ok("reviewer, direct to the database: the same", dv.waiting === 1 && !dv.payments && !dv.people && !dv.devices && !dv.log, JSON.stringify(dv));
  ok("student review, direct to the database: no people, payments, devices, unpublished content or log", !dp.people && !dp.payments && !dp.devices && !dp.waiting && !dp.log, JSON.stringify(dp));
  ok("author without the code, direct to the database: nothing at all", Object.values(dn).every((x) => !x), JSON.stringify(dn));

  // ---- nobody publishes their own work ----
  await svc.from("mcqs").update({ author_id: reviewer.id }).eq("id", mcq); await V.submit(`/admin/check/mcq/${mcq}`, `value="${mcq}"`, {}); { const form = formOn((await B.get(`/admin/check/mcq/${mcq}`)).text, ">Publish<"), fd = new FormData(); fields(form).forEach(([k, v]) => fd.append(k, v)); const r = await fetch(`${BASE}/admin/check/mcq/${mcq}`, { method: "POST", body: fd, headers: { cookie: V.hdr() }, redirect: "manual" }); V.eat(r); await r.arrayBuffer(); }
  ok("reviewer: cannot publish an item of their own, not even with the form of someone else", (await svc.from("mcqs").select("status").eq("id", mcq).single()).data.status === "waiting_for_checking");

  // ---- the team list and changing a role ----
  let r = await B.get("/admin/settings"); const list = T(r).match(/<ul class="team">[\s\S]*?<\/ul>/)?.[0] ?? "", shut = (await svc.from("profiles").select("id").neq("role", "student").neq("account_status", "active")).data.map((x) => x.id), mails = (await svc.auth.admin.listUsers({ perPage: 1000 })).data.users.filter((u) => shut.includes(u.id)).map((u) => u.email);
  ok("team list: every open member with name, email and role; no closed account", [[boss, "Superadmin"], [author, "Author"], [reviewer, "Reviewer"], [ops, "Student Review"]].every(([u, n]) => { const li = list.split("<li").find((x) => x.includes(u.email)); return li?.includes(`TEST ${u.email.split(".")[2]}`) && li.includes(n); }) && !mails.some((m) => list.includes(m)), `${shut.length} closed accounts not listed`);
  ok("Settings: no backup line and nothing in its place", !/backup/i.test(T(r)));
  const role = async () => (await svc.from("profiles").select("role").eq("id", student.id).single()).data.role;
  r = await B.submit("/admin/settings", 'name="email"', { email: student.email, role: "author", code: "000000" }); ok("a role with a wrong code: refused", (await role()) === "student" && /not correct/.test(r.text));
  r = await B.submit("/admin/settings", 'name="email"', { email: student.email, role: "author", code: totp(boss.secret) }); ok("superadmin adds a member with a fresh code", (await role()) === "author" && /is now Author/.test(T(r)));
  r = await B.submit("/admin/settings", `name="id" value="${student.id}"`, { role: "student", code: totp(boss.secret) }); ok("and takes the role away again", (await role()) === "student" && /no longer in the team/.test(T(r)), (await role()));

  // ---- remember this device for 30 days ----
  const D = new Session(author); D.did = A.did; await D.signIn(); // password only
  r = await D.get("/admin"); ok("password alone: the code is asked", /\/admin\/mfa$/.test(r.loc ?? ""), r.loc);
  r = await D.submit("/admin/mfa", 'name="code"', { code: "000000", factor: author.factorId, remember: "on" }); ok("a wrong code is refused in words", /not correct/.test(r.text) && r.status === 200, r.status);
  r = await D.submit("/admin/mfa", 'name="code"', { code: totp(author.secret), factor: author.factorId, remember: "on" }); ok("the right code opens the team area", /\/admin$/.test(r.loc ?? ""), `${r.status} ${r.loc}`);
  const until = async () => (await svc.from("devices").select("code_remembered_until").eq("student_id", author.id).is("revoked_at", null).order("last_seen_at", { ascending: false }).limit(1)).data?.[0]?.code_remembered_until;
  const daysLeft = Math.round((new Date(await until()) - Date.now()) / 864e5); ok("remembered on the server for 30 days", daysLeft === 30, daysLeft);
  const again = async (u, s) => { const n = new Session(u); n.did = s.did; await n.signIn({ keep: true }); return n; };
  let D2 = await again(author, D); r = await D2.get("/admin"); ok("same device, new login with the password only: no code is asked", r.status === 200, `${r.status} ${r.loc}`);
  const other = new Session(author); await other.signIn({ keep: true }); await svc.from("devices").insert({ student_id: author.id, device_class: "mobile", fingerprint_hash: (await import("node:crypto")).createHash("sha256").update(other.did).digest("hex") });
  r = await other.get("/admin"); ok("another device: the code is asked", /\/admin\/mfa$/.test(r.loc ?? ""), `${r.status} ${r.loc}`);
  await svc.from("profiles").update({ role: "reviewer" }).eq("id", author.id); r = await D2.get("/admin"); ok("after a role change: the code is asked again", /\/admin\/mfa$/.test(r.loc ?? "") && !(await until()), `${r.status} ${r.loc}`);
  await D2.submit("/admin/mfa", 'name="code"', { code: totp(author.secret), factor: author.factorId, remember: "on" }); D2 = await again(author, D); ok("remembered once more", (await D2.get("/admin")).status === 200);
  await svc.auth.admin.updateUserById(author.id, { password: `${PASS}x` }); ok("after a new password: nothing is remembered", !(await until()));
  await svc.auth.admin.updateUserById(author.id, { password: PASS });
  const E = new Session(boss); E.did = B.did; await E.signIn(); await E.submit("/admin/mfa", 'name="code"', { code: totp(boss.secret), factor: boss.factorId, remember: "on" }); const E2 = await again(boss, E); const cfg = async () => JSON.stringify((await svc.from("site_settings").select("key,value").order("key")).data), c0 = await cfg();
  r = await E2.submit("/admin/settings", 'name="bank_details"', { bank_details: "HACKED", code: "" }); ok("a remembered device still needs a fresh code for payment details", (await cfg()) === c0 && /Type the 6-digit code/.test(r.text), r.status);
  await svc.from("site_settings").update({ updated_by: null }).in("updated_by", users.map((u) => u.id));
} catch (e) { ok("the run reached its end", false, e.stack); } finally {
  const { data: q } = await svc.from("mcqs").select("id").eq("stem", "TEST roles question"); for (const x of q ?? []) await svc.from("mcqs").delete().eq("id", x.id);
  await svc.from("topics").delete().like("title", "TEST topic roles%"); await svc.from("promo_codes").delete().eq("code", "TESTROLESHACK");
  for (const u of users) { const { error } = await svc.auth.admin.deleteUser(u.id); if (error) { await svc.from("profiles").update({ role: "student" }).eq("id", u.id); await lockUser(u.id); console.log("note: kept and locked because of the activity log:", u.email); } }
}
done();

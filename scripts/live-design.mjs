// Live proof of the 2026-12-22 design run: admin-only experience, TEST content hidden from real students, one count
// everywhere, search, profile, Pakistan time, password reset, 404, no free-preview numbers. Temporary accounts only.
import { randomBytes } from "node:crypto";
import { svc, ok, done, mkUser, rmUser, Session, BASE, PASS } from "./live-lib.mjs";
import { SEED_MOCK } from "../lib/student/test-content.ts";

const part = process.argv[2] ?? "all"; // access | student | all (the two halves can run side by side)
const users = [];
/** A real-looking student: not a TEST address, so the site must hide TEST content from it. */
async function realStudent() {
  const email = `cme.shot.${randomBytes(3).toString("hex")}@gmail.com`;
  const { data, error } = await svc.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: { name: "Sample Student", whatsapp: "03001234567", college: "Sample College", university: "Sample University", year: "1st Year" } });
  if (error) throw error; const u = { id: data.user.id, email }; users.push(u); return u;
}
const T = (r) => r.text.replaceAll("<!-- -->", "");
const body = (r) => T(r).replace(/<script[\s\S]*?<\/script>/g, "");
const to = (r, p) => r.status >= 300 && r.status < 400 && new URL(r.loc, BASE).pathname === p;
try {
  const real = await realStudent(), boss = await mkUser("boss", "superadmin"), tester = await mkUser("tester"); users.push(boss, tester);
  const row = async (t, q) => (await q(svc.from(t).select("id"))).data[0].id;
  const topic = await row("topics", (q) => q.eq("title", "TEST Topic One")), note = await row("notes", (q) => q.eq("topic_id", topic).eq("kind", "master").like("title", "TEST Master Notes — Topic%"));
  const mock = await row("mock_exams", (q) => q.eq("id", SEED_MOCK));
  const mcq = await row("mcqs", (q) => q.eq("topic_id", topic).eq("status", "published").limit(1)), block = await row("blocks", (q) => q.eq("position", 1));
  let r;

  // ---- admin-only experience ----
  if (part !== "student") {
  const L = new Session(boss);
  r = await L.submit("/login", 'name="password"', { email: boss.email, password: PASS });
  ok("admin login lands in /admin", to(r, "/admin"), `${r.status} ${r.loc}`);
  r = await L.get("/admin"); ok("still MFA first: password alone is sent to /admin/mfa", to(r, "/admin/mfa"), r.loc);
  const A = await new Session(boss).signIn({ mfa: true });
  for (const p of ["/", "/browse", "/qbank", "/notes", "/quiz-builder", "/mocks", "/bookmarks", "/plans", "/plans/pay?plan=yearly", "/settings", "/analytics", `/topic/${topic}`, `/read/note/${note}`, `/read/topic/${topic}?kind=master&embed=1`]) {
    r = await A.get(p); ok(`admin on ${p.split("?")[0].replace(/[0-9a-f-]{36}/, "<id>")} is sent to /admin`, to(r, "/admin"), `${r.status} ${r.loc}`);
  }
  r = await A.get("/admin");
  const links = [...body(r).matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]).filter((h) => !h.startsWith("/_next") && !/\.(png|ico|css|webp)/.test(h));
  ok("admin panel links only to /admin pages, has no AI chat, has Log out", r.status === 200 && links.length >= 5 && links.every((h) => h.startsWith("/admin")) && !/class="doctor"|Plans/.test(body(r)) && /aria-label="Log out"/.test(r.text), links.filter((h) => !h.startsWith("/admin")).join(" "));

  }

  // ---- student side ----
  const SL = new Session(real);
  r = await SL.submit("/login", 'name="password"', { email: real.email, password: PASS }); ok("student login lands on the dashboard", to(r, "/"), r.loc);
  const S = SL; // keeps the device registered by this login
  for (const p of ["/admin", "/admin/content", "/admin/students", "/admin/mfa"]) { r = await S.get(p); ok(`student on ${p}: 404, CME page`, r.status === 404 && /This page is not here/.test(r.text) && !/What needs attention/.test(r.text), r.status); }
  if (part !== "student") {
  const pages = {};
  const at = `${block}?module=${(await svc.from("modules").select("id").eq("block_id", block).order("position").limit(1)).data[0].id}`;
  for (const p of ["/", "/browse", `/browse/${at}`, `/qbank?block=${block}`, `/qbank?${at.split("?")[1]}`, `/mocks?block=${block}`, `/notes?kind=master&block=${block}`, "/flashcards", "/ospe", "/planner", "/qbank", "/notes", "/notes?kind=master", "/notes?kind=revision", "/quiz-builder", "/mocks", "/plans", "/plans/pay?plan=yearly", "/analytics", "/bookmarks", "/settings", "/contact", "/search?q=TEST"]) pages[p] = await S.get(p);
  const bad = (f) => Object.entries(pages).filter(([, x]) => f(x)).map(([p]) => p).join(" ");
  ok("all student pages answer 200", !bad((x) => x.status !== 200), bad((x) => x.status !== 200));
  ok("no admin entry anywhere for a student", !bad((x) => /href="\/admin/.test(x.text)), bad((x) => /href="\/admin/.test(x.text)));
  ok("no TEST content on any student page", !bad((x) => /TEST (Topic|Mock|seed|(Master|Revision) Notes (—|from))/.test(x.text)), bad((x) => /TEST (Topic|Mock|seed|(Master|Revision) Notes (—|from))/.test(x.text)));
  const nums = (x) => /\b(10|ten|2|two) free (MCQs|notes)|\b(free (preview|plan)|preview)\b[^.]{0,40}\b(10|ten|2|two) (MCQs|notes)/i.test(body(x)); // a topic may really have 10 MCQs and 2 notes; only the size of the preview is not advertised
  ok("free preview size is never a number", !bad(nums), bad(nums));
  const zero = Object.entries(pages).filter(([p]) => ["/", "/browse", "/analytics"].includes(p)); // zero is a value and is shown (brief of 23 Dec 2026)
  ok("a student who has not started sees a real 0% on dashboard, curriculum and analytics", zero.length === 3 && zero.every(([, x]) => />0%</.test(body(x))), zero.map(([p, x]) => `${p} ${/>0%</.test(body(x))}`).join(", "));
  ok("no screen says being prepared or coming soon", !bad((x) => /being prepared|coming soon/i.test(body(x))), bad((x) => /being prepared|coming soon/i.test(body(x))));
  ok("first screen has one clear step", (body(pages["/"]).match(/class="btn"/g) ?? []).length === 1 && (body(pages["/"]).match(/class="banner"/g) ?? []).length === 1);
  // ---- one place, said once (24 Dec 2026) ----
  const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), all = (x, re) => [...body(x).matchAll(re)].map((m) => plain(m[1]));
  const heads = (x) => all(x, /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/g), twice = bad((x) => new Set(heads(x)).size !== heads(x).length);
  ok("every screen has one main heading, and no heading is on a screen twice", !twice && !bad((x) => all(x, /<h1[^>]*>([\s\S]*?)<\/h1>/g).length !== 1), twice || bad((x) => all(x, /<h1[^>]*>([\s\S]*?)<\/h1>/g).length !== 1));
  const trail = (x) => /<nav class="crumbs"[^>]*>([\s\S]*?)<\/nav>/.exec(body(x))?.[1], deep = Object.entries(pages).filter(([, x]) => trail(x));
  ok("the way back starts with the word Dashboard and never repeats the open page", deep.length >= 5 && deep.every(([, x]) => /^Dashboard/.test(plain(trail(x))) && !all(x, /<nav class="crumbs"[^>]*>([\s\S]*?)<\/nav>/g).join(" ").split(" / ").includes(heads(x)[0])), deep.map(([p]) => p).join(" "));
  const kids = [`/browse/${at}`, `/qbank?block=${block}`, `/qbank?${at.split("?")[1]}`, `/notes?kind=master&block=${block}`].filter((p) => /class="tabs"|role="tab"|class="choices"/.test(body(pages[p])));
  ok("a child page has no tabs of its own level", !kids.length, kids.join(" ")); ok("a block without a module opens Curriculum with that block chosen", to(await S.get(`/browse/${block}`), "/browse"));
  ok("help is called Help & Support everywhere", !bad((x) => /Talk to us|Contact us|>Contact</.test(body(x))) && [...body(pages["/"]).matchAll(/Help &amp; Support/g)].length >= 2);
  ok("free: Quiz Builder works (nothing disabled), Mock exams stay a preview", /Number of MCQs/.test(body(pages["/quiz-builder"])) && !/<fieldset disabled=""/.test(pages["/quiz-builder"].text) && /Real exam conditions/.test(body(pages["/mocks"])) && /part of the paid plans/.test(body(pages["/mocks"])) && !/Start exam/.test(pages["/mocks"].text));
  { const plan = await S.get("/planner"), dead = (x) => (x.text.match(/<input(?=[^>]*type="checkbox")[^>]*disabled=""/g) ?? []).length, quiz = body(pages["/quiz-builder"]), empty = (quiz.match(/No MCQs yet/g) ?? []).length, topics = (quiz.match(/name="topic"/g) ?? []).length;
    ok("free: every box in the Planner can be ticked; in Quiz Builder exactly the parts without MCQs are off and say so (none are off while the whole bank is empty)", plan.status === 200 && !dead(plan) && dead(pages["/quiz-builder"]) === empty && (topics > 0 || empty === 0), `${topics} topics, ${empty} without MCQs`); }
  ok("no answers yet: accuracy says Not yet, never 0%", />Not yet</.test(body(pages["/"])) && !/Accuracy<\/[a-z]+>\s*<[^>]+>(<[^>]+>)*0%/.test(body(pages["/"])));
  for (const [n, p] of [["topic", `/topic/${topic}`], ["note", `/read/note/${note}`]]) { r = await S.get(p); ok(`direct link to a TEST ${n}: 404`, r.status === 404, r.status); }
  r = await S.get(`/qbank/start?mcq=${mcq}&mode=tutor`); ok("TEST question cannot be started by link", !/\/session\//.test(r.loc ?? ""), r.loc);
  ok("no session was created for it", ((await svc.from("quiz_sessions").select("id").eq("student_id", real.id)).data ?? []).length === 0);
  r = await S.submit("/quiz-builder", "Create quiz", { mode: "tutor", count: "10", topic: [topic], pool: "mix" }); ok("free presses Create quiz: the plan message with a way to Plans, no session", r.status === 200 && !r.loc && /Quiz Builder is for paid students/.test(r.text) && ((await svc.from("quiz_sessions").select("id").eq("student_id", real.id)).data ?? []).length === 0, `${r.status} ${r.loc}`);
  void mock;
  const N = new Session(real); r = await N.get("/"); ok("signed out, / opens the public page", to(r, "/welcome"), r.loc);
  r = await N.get("/qbank"); ok("signed out, any other page asks for login", to(r, "/login"), r.loc);
  r = await N.get("/welcome"); ok("public page: prices, no admin link, no made-up numbers", r.status === 200 && /1,500/.test(r.text) && !/\/admin/.test(body(r)) && !/\d[\d,]*\+|trusted by/i.test(body(r)));
  }

  if (part !== "access") {
  // ---- search ----
  r = await S.get("/search?q=blood"); ok("search 'blood' finds the module, with a working link", />Blood</.test(body(r)) && /Module in Block A/.test(body(r)) && /href="\/browse\/[0-9a-f-]+\?module=/.test(r.text));
  r = await S.get("/search?q=Anatomy"); ok("search 'Anatomy' finds the subject in every module", (body(r).match(/Subject in /g) ?? []).length === 5, (body(r).match(/Subject in /g) ?? []).length);
  r = await S.get("/search?q=zzqq"); ok("search with no result says so", /Nothing found for/.test(r.text));

  // ---- settings ----
  const good = { name: "Sample Student Two", whatsapp: "0311-7654321", college: "Other College", university: "Other University", year: "2nd Year" };
  r = await S.submit("/settings", 'name="whatsapp"', good);
  const prof = async () => (await svc.from("profiles").select("display_name, whatsapp, college, university, year, role").eq("id", real.id).single()).data;
  let p1 = await prof(); ok("profile edit is saved", /Your changes are saved/.test(r.text) && p1.display_name === good.name && p1.whatsapp === good.whatsapp && p1.year === "2nd Year", JSON.stringify(p1));
  r = await S.submit("/settings", 'name="whatsapp"', { ...good, whatsapp: "abc", role: "superadmin" });
  p1 = await prof(); ok("bad number refused with a message, nothing changed, role cannot be sent", /valid WhatsApp number/.test(r.text) && p1.whatsapp === good.whatsapp && p1.role === "student");
  await svc.from("devices").update({ last_seen_at: new Date(Date.now() - 60_000).toISOString() }).eq("student_id", real.id);
  const seen = (await svc.from("devices").select("last_seen_at").eq("student_id", real.id).is("revoked_at", null).single()).data.last_seen_at;
  const pkt = new Date(new Date(seen).getTime() + 5 * 3600e3), hh = pkt.getUTCHours();
  const want = `${hh % 12 || 12}:${String(pkt.getUTCMinutes()).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`;
  r = await S.get("/settings"); ok("device time is Pakistan time", body(r).toLowerCase().includes(want), want);

  // ---- counts: the same everywhere (TEST account sees the TEST content) ----
  // A paid tester: which topics are the Free preview, and which one the dashboard offers first, is the team's choice and changes.
  { const p = await svc.from("subscriptions").insert({ student_id: tester.id, plan: "monthly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "live-design" }); if (p.error) throw p.error; }
  const X = await new Session(tester).signIn();
  const sub = (await svc.from("topics").select("subject_id").eq("id", topic).single()).data.subject_id;
  const home = body(await X.get("/")), hub = body(await X.get(`/topic/${topic}`)), bank = body(await X.get(`/qbank?subject=${sub}`));
  const list = async (k) => (body(await X.get(`/notes?kind=${k}&subject=${sub}`)).match(/<b[^>]*>TEST Topic One<\/b>/g) ?? []).length;
  const notes = (await list("master")) + (await list("revision"));
  const card = home.slice(home.indexOf('class="card resume"')), offered = /href="\/topic\/([0-9a-f-]{36})"/.exec(card)?.[1], first = Number(/of (\d+) MCQs? tried|>(\d+) MCQs?</.exec(card)?.slice(1).find(Boolean));
  const inBank = async (t) => (await svc.from("mcqs").select("id", { count: "exact", head: true }).eq("topic_id", t).eq("status", "published")).count, n = await inBank(topic), said = Number(/(\d+) notes?</.exec(hub)?.[1]);
  ok("topic: dashboard, topic page, notes list and the bank agree", n > 0 && hub.includes(`${n} MCQs, `) && said === notes && first === await inBank(offered) && body(await X.get(`/topic/${offered}`)).includes(`${first} MCQs`), `topic ${n}, notes ${said} / list ${notes}, dashboard ${first}`);
  const inSub = (await svc.from("topics").select("id").eq("subject_id", sub)).data.map((t) => t.id), { count: phys } = await svc.from("mcqs").select("id", { count: "exact", head: true }).in("topic_id", inSub).eq("status", "published");
  ok("subject: MCQ Bank total is the published count", phys > 0 && bank.includes(`Total MCQs<b>${phys}</b>`), phys);

  // ---- bookmark feedback ----
  r = await X.submit(`/topic/${topic}`, 'name="type"', {}); ok("saving a note says so", /Saved to Bookmarks/.test(r.text) && /aria-pressed="true"/.test(r.text));

  // ---- password reset (link made by the server, no email needed) ----
  const link = async () => (await svc.auth.admin.generateLink({ type: "recovery", email: real.email })).data.properties.hashed_token;
  const G = new Session(real);
  r = await G.get("/reset-password"); r = await G.submit("/reset-password", 'name="password"', { password: "NewPass-98765" });
  ok("no new password without a reset link", to(r, "/forgot-password"), `${r.status} ${r.loc}`);
  r = await G.get("/auth/confirm?token_hash=nonsense&type=recovery"); ok("bad link goes back to Forgot password", to(r, "/forgot-password"), r.loc);
  const hash = await link(), R = new Session(real);
  r = await R.get(`/auth/confirm?token_hash=${hash}&type=recovery`); ok("reset link opens the new-password page", to(r, "/reset-password"), r.loc);
  r = await R.submit("/reset-password", 'name="password"', { password: "short" }); ok("short password refused with the rule", /8 to 72 characters/.test(r.text) && r.status === 200);
  r = await R.submit("/reset-password", 'name="password"', { password: "NewPass-98765" }); ok("new password saved, back to login", to(r, "/login"), r.loc);
  r = await new Session(real).get(`/auth/confirm?token_hash=${hash}&type=recovery`); ok("a used link does not work twice", to(r, "/forgot-password"), r.loc);
  r = await new Session(real).submit("/login", 'name="password"', { email: real.email, password: PASS }); ok("old password no longer works", /not correct/.test(r.text));
  r = await new Session(real).submit("/login", 'name="password"', { email: real.email, password: "NewPass-98765", replace: "on" }); ok("new password logs in", to(r, "/"), r.loc);
  }
} finally { for (const u of users) await rmUser(u); }
done();

// Phase 2 live proof: flashcards (written -> checked -> studied), own notes, study planner. Real website, real database, TEST data only.
//   node scripts/live-phase2.mjs cards | plan | gates   three independent parts, may run side by side (about a minute each)
// Needs migrations 0020 and 0023, the TEST seed and the running website. All its rows and accounts are deleted.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { ANON, BASE, SEED_TOPICS, URL_, PASS, Session, done, mkUser, ok, rmUser, svc } from "./live-lib.mjs";

const T = Object.fromEntries((await svc.from("topics").select("id,title").in("id", SEED_TOPICS)).data.map((t) => [t.title.split(" ").pop(), t.id]));
const note = (await svc.from("notes").select("id,content_version").eq("topic_id", T.One).eq("kind", "master").like("title", "TEST Master Notes — Topic%").single()).data;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pkt = (d = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(Date.now() + d * 864e5));
const part = process.argv[2], CARDS = !part || part === "cards", PLAN = !part || part === "plan", GATES = !part || part === "gates";
const users = []; let chrome, ws, dir;
const began = Date.now(), late = () => { if (Date.now() - began > 165000) throw new Error("out of time (165 s)"); }; // stops itself, so its rows are always removed
const user = async (tag, role) => { const u = await mkUser(`p2${tag}`, role); users.push(u); return u; };

try {
  const [au, re, pa, fr, mo, ye] = await Promise.all([CARDS && user("author", "author"), CARDS && user("reviewer", "reviewer"), user("paid"), user("free"), GATES && user("monthly"), CARDS && user("yearly")]);
  const year = mo ? await svc.from("subscriptions").insert({ student_id: mo.id, plan: "monthly", ends_at: new Date(Date.now() + 30 * 864e5).toISOString(), reason: "TEST live-phase2" }) : null; if (year?.error) throw year.error;
  await svc.from("subscriptions").insert({ student_id: pa.id, plan: PLAN ? "yearly" : "monthly", ends_at: new Date(Date.now() + 30 * 864e5).toISOString(), reason: "TEST live-phase2" });
  const [A, R, P, F] = await Promise.all([CARDS && new Session(au).signIn({ mfa: true }), CARDS && new Session(re).signIn({ mfa: true }), new Session(pa).signIn(), new Session(fr).signIn()]);
  const Y = ye && await new Session(ye).signIn(); if (ye) await svc.from("subscriptions").insert({ student_id: ye.id, plan: "yearly", ends_at: new Date(Date.now() + 30 * 864e5).toISOString(), reason: "TEST live-phase2" });
  let r;

  const ids = [], L = "/admin/content/flashcards", fields = (n) => ({ topic: T.One, kind: "qa", front: `TEST card front ${n}`, back: `TEST card back ${n}`, source: `note:${note.id}`, mcq: "" });
  if (CARDS) {
  // ---- admin: write, send, check, publish ----
  r = await A.submit(`${L}/new`, "Send for checking", { ...fields(0), topic: "", intent: "submit" }); ok("a card without a topic is refused in words", /class="answer bad"[^]*topic/i.test(r.text), r.status);
  r = await A.submit(`${L}/new`, "Send for checking", { ...fields(0), topic: T.Two, intent: "submit" }); ok("notes of another topic are refused as its source", /class="answer bad"/.test(r.text) && !r.loc, r.status);
  r = await A.submit(`${L}/new`, "Send for checking", { ...fields(0), kind: "image", intent: "submit" }); ok("a picture card without a picture cannot be sent", /Add the picture/.test(r.text));
  for (const n of [1, 2, 3]) { r = await A.submit(`${L}/new`, "Send for checking", { ...fields(n), ...(n === 3 && { source: "" }), intent: "submit" }); ids.push(r.loc?.match(/flashcards\/([0-9a-f-]{36})/)?.[1]); }
  ok("author writes three cards, one with no source, and sends them for checking", ids.every(Boolean) && (await svc.from("flashcards").select("status").in("id", ids)).data.every((c) => c.status === "waiting_for_checking"), r.status);
  r = await A.get(`/admin/check/card/${ids[0]}`); ok("author cannot open the check screen", r.status !== 200, r.status);
  ok("the setting \"new flashcards a day\" is gone", !(await svc.from("site_settings").select("key").eq("key", "flashcard_new_per_day")).data.length);
  r = await P.get("/flashcards"); ok("cards waiting for checking are not counted for students", r.status === 200 && !/TEST card/.test(r.text));
  for (const id of ids) r = await R.submit(`/admin/check/card/${id}`, ">Publish<");
  ok("a second person publishes them", (await svc.from("flashcards").select("status,reviewer_id").in("id", ids)).data.every((c) => c.status === "published" && c.reviewer_id === re.id), r.loc);
  // Other cards already started today, so the students stand two (Monthly, 15) and one (Yearly, 30) before their limit.
  const more = (await svc.from("flashcards").insert(Array.from({ length: 29 }, (_, i) => ({ topic_id: T.Two, kind: "qa", front: `TEST other ${i}`, back: "TEST", author_id: au.id, status: "waiting_for_checking" }))).select("id")).data.map((c) => c.id); const up = await svc.from("flashcards").update({ status: "published", reviewer_id: re.id }).in("id", more); if (up.error) throw up.error;
  const started = (who, k) => more.slice(0, k).map((card_id) => ({ student_id: who.id, card_id, stability: 5, difficulty: 5, reps: 1, first_on: pkt(), last_at: new Date(Date.now() - 6e5).toISOString(), due_at: new Date(Date.now() + 5 * 864e5).toISOString() })); const ins = await svc.from("flashcard_reviews").insert([...started(pa, 13), ...started(ye, 29)]); if (ins.error) throw ins.error;

  }

  // ---- free: visible but locked, no card text anywhere ----
  if (!PLAN) {
  r = await F.get("/flashcards"); ok("free: flashcards visible and locked, no card text", r.status === 200 && /part of the paid plans/.test(r.text) && !/TEST card/.test(r.text));
  r = await F.get(`/flashcards/study?topic=${T.One}`); ok("free: study link goes to Plans", /\/plans/.test(r.loc ?? "") && !/TEST card/.test(r.text), r.loc);
  for (const p of ["/planner", "/planner/new"]) { r = await F.get(p); ok(`free: ${p} opens and nothing on it is disabled as a lock`, r.status === 200 && !/<fieldset[^>]*disabled/.test(r.text), `${r.status} ${r.loc}`); }
  for (const [who, u] of [["free", fr], ["paid", pa]]) { const sb = createClient(URL_, ANON, { auth: { persistSession: false } }); await sb.auth.signInWithPassword({ email: u.email, password: PASS });
    const c = await sb.from("flashcards").select("front"); ok(`${who}: the API gives no cards`, !c.data?.length); const s = await sb.rpc("save_card_review", {}); ok(`${who}: the API gives no rating function`, !!s.error);
    const w = await sb.from("own_notes").insert({ student_id: u.id, topic_id: T.One, body: "x" }); ok(`${who}: no direct write to own notes`, !!w.error); }
  r = await P.get("/admin/content/flashcards"); ok("student gets no admin flashcards screen", r.status !== 200, r.status);
  }
  for (const p of ["/ospe", "/ospe?tab=viva", "/mocks?view=papers"]) { r = await P.get(p); ok(`${p} opens`, r.status === 200, r.status); }

  // ---- paid student in a real browser ----
  dir = mkdtempSync(join(tmpdir(), "cme-p2-"));
  chrome = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((res, rej) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) res(m[0]); }); setTimeout(() => rej(new Error("chrome did not start")), 20000); });
  ws = new WebSocket(url); await new Promise((x) => { ws.onopen = x; });
  let n = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? {}); wait.delete(m.id); };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { late(); const t = setTimeout(() => rej(new Error(`no reply: ${method}`)), 20000); wait.set(++n, (x) => { clearTimeout(t); res(x); }); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, S); await send("Runtime.enable", {}, S); await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, S);
  for (const [name, value] of Object.entries(P.jar)) await send("Network.setCookie", { name, value, url: BASE }, S);
  const js = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S)).result?.value;
  const until = async (e) => { for (let i = 0; i < 100; i++) { if (await js(`!!(${e})`)) return true; await sleep(250); } return false; };
  const open = async (p) => { await send("Page.navigate", { url: BASE + p }, S); await until("document.readyState === 'complete' && !document.querySelector('.sk') && document.querySelector('main')"); await sleep(1200); };
  const text = () => js("document.querySelector('main').innerText"), btn = (t, root = "main") => js(`(() => { const b = [...document.querySelectorAll('${root} button')].find((x) => x.innerText.trim().startsWith(${JSON.stringify(t)}) && !x.disabled && !x.closest('fieldset:disabled')); b?.click(); return !!b; })()`);
  const fill = (sel, v) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : e.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const key = (k, code) => js(`window.dispatchEvent.call(document.body, new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, code: ${JSON.stringify(code)}, bubbles: true }))`);
  const all = async (u = pa) => (await svc.from("flashcard_reviews").select("*").eq("student_id", u.id)).data, review = async () => (await all()).filter((x) => ids.includes(x.card_id));
  const as = async (who) => { await send("Network.clearBrowserCookies", {}, S); for (const [name, value] of Object.entries(who.jar)) await send("Network.setCookie", { name, value, url: BASE }, S); };

  if (CARDS) {
  const html = (await P.get(`/flashcards/study?topic=${T.One}`)).text; ok("only one card is sent, never the set", new Set(html.match(/TEST card front \d/g)).size === 1);
  await open(`/flashcards/study?topic=${T.One}`);
  ok("the answer is hidden until the card is turned", !/TEST card back/.test(await text()) && await js("document.querySelector('.rate').disabled"));
  await key(" ", "Space"); ok("Space turns the card and shows its source", await until("/TEST card back/.test(document.querySelector('.study-card').innerText) && document.querySelector('.study-card .link')"));
  await key("3", "Digit3"); ok("3 rates it Good and the next card comes", await until("/Card 2/.test(document.querySelector('.study-card')?.innerText)"));
  let rows = await review(); ok("the rating is saved with a later due date", rows.length === 1 && rows[0].reps === 1 && new Date(rows[0].due_at) > new Date(Date.now() + 864e5), rows[0]?.due_at);
  await js("document.querySelector('.study-card [aria-label=\"Mark this card\"]').click()"); await until("document.querySelector('.study-card [aria-label=\"Remove the mark\"]') && document.querySelector('.study-card').getAttribute('aria-busy') === 'false'"); await btn("Show answer"); await until("!document.querySelector('.rate').disabled && getComputedStyle(document.querySelector('.rates')).visibility === 'visible'"); await btn("Again");
  ok("Monthly: after the 15th new card of the day no other starts; the Again card returns", await until("/Card 3/.test(document.querySelector('.study-card')?.innerText)") && !/\bNew\b/.test(await js("document.querySelector('.study-card header').innerText")), await js("document.querySelector('.study-card')?.innerText"));
  rows = await review(); const again = rows.find((x) => x.lapses > 0 || new Date(x.due_at) < new Date(Date.now() + 36e5)); ok("Again brings the card back within the hour; mark saved", rows.length === 2 && again?.marked === true, again?.due_at);
  await open("/flashcards?show=marked"); ok("marked cards tab shows the card's topic", /TEST Topic One/.test(await text()));
  await svc.from("flashcard_reviews").update({ due_at: new Date(Date.now() - 1000).toISOString() }).eq("student_id", pa.id); await open("/flashcards/study?set=due"); ok("due cards come back for review", /TEST/.test(await js("document.querySelector('.study-card')?.innerText")));
  await open("/"); ok("dashboard counts the due reviews", /15\s*\n?\s*flashcards to review/i.test(await text()));
  await open("/flashcards/study?set=due"); let turned = 0; for (; turned < 20; turned++) { await until("document.querySelector('.study-end, .study-card[aria-busy=false]')"); if (await js("!!document.querySelector('.study-end')") || !(await btn("Show answer"))) break; await until("!document.querySelector('.rate').disabled && getComputedStyle(document.querySelector('.rates')).visibility === 'visible'"); const was = await js("document.querySelector('.study-card').innerText"); await btn("Good"); await until(`document.querySelector('.study-card')?.innerText !== ${JSON.stringify(was)}`); }
  ok("Monthly: all 15 due reviews are taken on the same day, over no limit", turned === 15 && (await all()).every((x) => new Date(x.due_at) > new Date()), turned);
  await as(Y); await open(`/flashcards/study?topic=${T.One}`); ok("Yearly: the 30th new card of the day still starts", await btn("Show answer")); await until("!document.querySelector('.rate').disabled && getComputedStyle(document.querySelector('.rates')).visibility === 'visible'"); await btn("Good"); await until("document.querySelector('.study-end')"); await open(`/flashcards/study?topic=${T.One}`); ok("Yearly: after it the rest waits until tomorrow", await until("/started all the new cards for today/.test(document.querySelector('main').innerText)") && (await all(ye)).length === 30 && !/\b(15|30)\b/.test(await text()), (await all(ye)).length); await as(P);

  // ---- a changed source, hiding, editing ----
  await svc.from("notes").update({ content_version: note.content_version + 1 }).eq("id", note.id); await svc.from("notes").update({ content_version: note.content_version }).eq("id", note.id);
  ok("a changed note flags its own cards and no other", (await svc.from("flashcards").select("id,needs_check").in("id", ids)).data.every((c) => c.needs_check === (c.id !== ids[2])));
  await R.submit(`${L}/${ids[0]}`, "still right"); ok("a reviewer confirms one card", (await svc.from("flashcards").select("needs_check").eq("id", ids[0]).single()).data.needs_check === false);
  await A.submit(`${L}/${ids[1]}`, "Send for checking", { ...fields(2), back: "TEST card back changed", intent: "submit" }); ok("an edited card leaves the site until it is checked again", (await svc.from("flashcards").select("status,reviewer_id").eq("id", ids[1]).single()).data.status === "waiting_for_checking");
  await A.submit(`${L}/${ids[2]}`, "Hide from students"); ok("author hides a card", (await svc.from("flashcards").select("status").eq("id", ids[2]).single()).data.status === "hidden");

  }

  if (GATES) {
  // ---- planner: Free and Monthly use it, the Yearly message comes at Create ----
  const M = await new Session(mo).signIn();
  for (const [who, sess, u] of [["free", F, fr], ["monthly", M, mo]]) {
    await as(sess); await open("/planner/new"); await js("[...document.querySelectorAll('.plan-col input[type=checkbox]')].find((x) => !x.disabled).click()"); await fill('.plan-days input[type="number"]', "4");
    ok(`${who}: choices change the plan summary, no plan message yet`, /4 days/.test(await js("document.querySelector('.do-bar').innerText")) && !(await js("!!document.querySelector('dialog.gate[open]')")));
    await btn("Review plan"); await until("document.querySelector('.plan-list')"); ok(`${who}: the review works too`, await js("!!document.querySelector('.plan-list')")); await btn("Create study plan");
    ok(`${who}: Create study plan shows the Yearly message with a way to Plans`, await until("document.querySelector('dialog.gate[open]')") && /Yearly/.test(await js("document.querySelector('dialog.gate').innerText")) && await js("!!document.querySelector('dialog.gate a[href=\"/plans\"]')"), await js("document.querySelector('dialog.gate')?.innerText"));
    ok(`${who}: no plan was saved`, !(await svc.from("study_plans").select("id").eq("student_id", u.id)).data.length);
    const sb = createClient(URL_, ANON, { auth: { persistSession: false } }); await sb.auth.signInWithPassword({ email: u.email, password: PASS }); ok(`${who}: no plan can be written through the API`, !!(await sb.from("study_plans").insert({ student_id: u.id, starts_on: pkt(), ends_on: pkt(3) })).error);
  }
  await as(P);
  }

  if (PLAN) {
  // ---- own notes in the reader ----
  await open(`/read/note/${note.id}`); await until("[...document.querySelectorAll('main button')].some((b) => /Add a note|New note|Write a note/i.test(b.innerText))");
  await js("[...document.querySelectorAll('main button')].find((b) => /Add a note|New note|Write a note/i.test(b.innerText))?.click()"); await until("document.querySelector('#own-note')"); await fill("#own-note", "TEST my private note"); await btn("Save note"); await until("!document.querySelector('#own-note')");
  ok("own note is saved to the topic", (await svc.from("own_notes").select("topic_id,body").eq("student_id", pa.id)).data?.[0]?.body === "TEST my private note");
  await open("/bookmarks?show=notes"); ok("own note is listed in Saved Work", /TEST my private note/.test(await text())); r = await F.get("/bookmarks?show=notes"); ok("nobody else sees it", !/TEST my private note/.test(r.text));

  // ---- planner ----
  const plan = async () => (await svc.from("study_plans").select("*, items:study_plan_items(topic_id,day)").eq("student_id", pa.id).maybeSingle()).data, days = (p) => new Set(p.items.map((i) => i.day));
  await open("/planner/new"); await js("[...document.querySelectorAll('.plan-col input[type=checkbox]')].find((x) => !x.disabled).click()"); await fill('.plan-days input[type="number"]', "4"); await fill('.plan-off label input', pkt(1)); await btn("Add dates"); await sleep(300);
  ok("summary counts topics, days and unavailable dates", /4 days/.test(await js("document.querySelector('.do-bar').innerText")) && /1 day off/.test(await js("document.querySelector('.do-bar').innerText")), await js("document.querySelector('.do-bar').innerText"));
  await btn("Review plan"); await until("document.querySelector('.plan-list')"); await btn("Create study plan"); ok("the plan is created and opens", await until("location.pathname === '/planner' && document.querySelector('.cal')"));
  let p = await plan(); ok("topics lie on study days only", p?.items.length > 1 && !days(p).has(pkt(1)) && [...days(p)].every((d) => d >= pkt() && d <= pkt(3)), JSON.stringify([...(p ? days(p) : [])]));
  const total = p.items.length, mine = p.items[0].topic_id;
  await btn("Move topic"); await until("document.querySelector('.day-form')"); await fill('.day-form select', mine); await fill('.day-form input', pkt(3)); await btn("Move", ".day-form"); await until("/was moved/.test(document.querySelector('main').innerText)"); p = await plan(); ok("move topic", p.items.find((i) => i.topic_id === mine).day === pkt(3));
  await btn("Skip day"); await until("document.querySelector('.day-form')"); await fill('.day-form input', pkt(2)); await until("document.querySelector('.day-form button:not(:disabled)')"); ok("skip form is ready", await btn("Skip this day", ".day-form")); await until("/day is off/.test(document.querySelector('main').innerText)"); p = await plan(); ok("skip day moves its topics", p.off_dates.includes(pkt(2)) && !days(p).has(pkt(2)) && p.items.length === total, await js("document.querySelector('main [aria-label=\"Quick actions\"]').innerText"));
  await svc.from("study_plans").update({ starts_on: pkt(-2) }).eq("id", p.id); await svc.from("study_plan_items").update({ day: pkt(-1) }).eq("plan_id", p.id); await open("/planner");
  ok("missed topics are reported honestly", /from earlier days (is|are) not done/.test(await text())); await btn("Move to the days left"); await until("!/from earlier days/.test(document.querySelector('main').innerText)"); p = await plan(); ok("missed topics move into the days left", p.items.length === total && [...days(p)].every((d) => d >= pkt()), JSON.stringify([...days(p)]) + await js("document.querySelector('main .error')?.innerText"));
  await svc.from("study_plans").update({ ends_on: pkt(-1) }).eq("id", p.id); await svc.from("study_plan_items").update({ day: pkt(-1) }).eq("plan_id", p.id); await open("/planner"); ok("no days left is said plainly", /plan has ended/.test(await text()));
  await open("/planner?view=list"); ok("list view opens", await js("!!document.querySelector('.plan-list')"));

  }

  // ---- expiry: locks again, own things stay ----
  await svc.from("subscriptions").update({ ends_at: new Date(Date.now() - 1000).toISOString(), starts_at: new Date(Date.now() - 864e5).toISOString() }).eq("student_id", pa.id);
  if (CARDS || PLAN) { r = await P.get(`/flashcards/study?topic=${T.One}`); ok("after expiry study is locked", /\/plans/.test(r.loc ?? ""), r.loc); if (CARDS) ok("after expiry the card history is kept", (await review()).length === 2); }
  if (PLAN) { r = await P.get("/bookmarks?show=notes"); ok("after expiry own notes stay readable", /TEST my private note/.test(r.text)); ok("after expiry the study plan is kept", (await svc.from("study_plans").select("id").eq("student_id", pa.id)).data.length === 1); }
} catch (e) { ok("the run reached its end", false, e.stack); } finally {
  ws?.close(); chrome?.kill(); await sleep(600); if (dir) try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome still holds it */ }
  if (CARDS) await svc.from("notes").update({ content_version: note.content_version }).eq("id", note.id);
  await svc.from("flashcards").delete().in("author_id", users.map((u) => u.id)); await Promise.all(users.map(rmUser));
}
done();

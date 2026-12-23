// Design screenshots, desktop + mobile, through the installed Chrome (no extra dependency).
//   node scripts/shots.mjs before            all screens into docs/redesign-2026-12-23/before
//   node scripts/shots.mjs after home,plans  only the named screens
// One run at a time may use the TEST Yearly student (the device limit signs the other one out).
// Needs the dev server and the TEST seed. "new" = a fresh Free student (deleted again), "paid" = the TEST Yearly
// student, "admin" = a temporary superadmin with MFA (deleted again).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { BASE, PASS, Session, svc } from "./live-lib.mjs";

const [, , set = "after", only = ""] = process.argv;
const OUT = join("docs", "redesign-2026-12-23", set); mkdirSync(OUT, { recursive: true });
const pick = only ? only.split(",") : null;
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const topic = (await svc.from("topics").select("id").eq("title", "TEST Topic One").single()).data.id;
const note = (await svc.from("notes").select("id").eq("topic_id", topic).eq("kind", "master").like("title", "TEST Master Notes — Topic%").single()).data.id;
const block = (await svc.from("blocks").select("id").eq("position", 1).single()).data.id;
const mod = (await svc.from("modules").select("id").eq("block_id", block).eq("title", "Foundation").single()).data.id;

const mine = (await svc.from("topics").select("subject_id").eq("id", topic).single()).data.subject_id;
const cvs = (await svc.from("modules").select("id").eq("title", "CVS").single()).data.id;
const phys = (await svc.from("subjects").select("id").eq("module_id", mod).eq("title", "Physiology").single()).data.id;
// Rules of this design, checked on every screen that is photographed: no picture in an upright box or stretched, nothing under the doctor, no words run together.
const RULES = `(() => { const out = [], seen = (e) => e.getClientRects().length > 0;
  const side = document.querySelector(".sidebar"), main = document.querySelector(".shell .main"); if (main && Math.round(main.getBoundingClientRect().left) !== (seen(side) ? side.offsetWidth : 0)) out.push("FRAME: page starts at " + Math.round(main.getBoundingClientRect().left) + "px, viewport " + innerWidth);
  for (const i of document.querySelectorAll("img[data-pic]")) { if (!seen(i)) continue; const b = i.getBoundingClientRect(); if (b.width / b.height < 1.2) out.push("UPRIGHT " + i.dataset.pic + " " + Math.round(b.width) + "x" + Math.round(b.height)); if (getComputedStyle(i).objectFit !== "cover") out.push("STRETCHED " + i.dataset.pic); if (i.complete && !i.naturalWidth) out.push("BROKEN " + i.dataset.pic); }
  const d = document.querySelector(".doctor"); if (d && seen(d)) { const a = d.getBoundingClientRect(); for (const e of document.querySelectorAll("main a, main button, main .card, main input, .foot a, .bottom-nav a, .bottom-nav summary")) { if (!seen(e)) continue; const b = e.getBoundingClientRect(); if (b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top && !(innerWidth < 901 && e.closest("main, .foot"))) out.push("UNDER THE DOCTOR " + (e.textContent || e.tagName).slice(0, 30)); } }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (n) => n.data && seen(n.parentElement) && !n.parentElement.closest("script, style, .sr-only, .answer-text, kbd") ? 1 : 2); let p = null, n;
  while ((n = w.nextNode())) { if (p && p.parentElement === n.parentElement && p.data.trim() && n.data.trim()) { let s = p.nextSibling; while (s && s.nodeType === 8) s = s.nextSibling; if (s === n) out.push("SPLIT TEXT " + (p.data.slice(-20) + "|" + n.data.slice(0, 20))); }
    else if (p && /[\\p{L}\\d]$/u.test(p.data) && /^[\\p{L}\\d]/u.test(n.data)) { const inline = (e) => { for (; e; e = e.parentElement) { const s = getComputedStyle(e).display; if (s !== "inline") return e; } }; if (inline(p.parentElement) === inline(n.parentElement) && !/^(flex|grid|inline-flex|inline-grid)$/.test(getComputedStyle(inline(p.parentElement)).display)) out.push("NO SPACE " + p.data.slice(-20) + "|" + n.data.slice(0, 20)); } p = n; }
  return [...new Set(out)].join("; "); })()`;

// Real pixels of every picture against the box it fills. ENLARGED means the file has fewer pixels than the space it covers on a normal screen. SIZES=1 lists them all.
const SHARP = `(async () => { const out = []; for (const i of document.querySelectorAll("img[data-pic]")) { if (!i.getClientRects().length) continue; const b = { width: i.offsetWidth, height: i.offsetHeight }; const f = await (await fetch(i.currentSrc)).blob(), p = await createImageBitmap(f);
  const one = Math.min(p.width / b.width, p.height / b.height), row = i.dataset.pic + " shown " + b.width + "x" + b.height + ", file " + p.width + "x" + p.height + " " + (f.size / 1024).toFixed(1) + "KB, " + one.toFixed(2) + " px per px"; if (one < .99) out.push("ENLARGED " + row); else if (LIST) out.push(row); } return [...new Set(out)].join("\\n    "); })()`.replace("LIST", String(Boolean(process.env.SIZES)));

const click = (sel) => `document.querySelector(${JSON.stringify(sel)})?.click()`;
const PLAN_GATE = `document.querySelector('.plan-col input[type=checkbox]:not(:disabled)').click();setTimeout(() => [...document.querySelectorAll('main button')].find((b) => b.innerText.trim().startsWith("Review plan")).click(), 400);setTimeout(() => [...document.querySelectorAll('main button')].find((b) => b.innerText.trim().startsWith("Create study plan")).click(), 1000)`;
const SCREENS = [
  ["login", null, "/login"], ["signup", null, "/signup"], ["forgot-password", null, "/forgot-password"],
  ["home", "new", "/"], ["browse", "new", "/browse"], ["block", "new", `/browse/${block}?module=${mod}`], ["qbank", "new", "/qbank"], ["quiz-builder", "new", "/quiz-builder"],
  ["mocks", "new", "/mocks"], ["notes", "new", "/notes"], ["plans", "new", "/plans"], ["pay", "new", "/plans/pay?plan=yearly"], ["search", "new", "/search?q=Blood"],
  ["ai-locked", "new", "/", click("button.doctor"), 1200, "view"], ["master", "new", `/notes?kind=master&block=${block}`], ["revision", "new", "/notes?kind=revision"], ["notes-module", "new", `/notes?kind=master&module=${mod}`], ["qbank-block", "new", `/qbank?block=${block}`], ["qbank-module", "new", `/qbank?module=${mod}`], ["qbank-cvs", "new", `/qbank?module=${cvs}`], ["qbank-topics", "new", `/qbank?subject=${phys}`], ["mocks-block", "new", `/mocks?block=${block}`], ["browse-subject", "new", "/browse?by=subject"], ["welcome", null, "/welcome"], ["coverage", "new", "/analytics?view=coverage"], ["bookmarks", "new", "/bookmarks"], ["analytics", "new", "/analytics"], ["settings", "new", "/settings"], ["contact", "new", "/contact"], ["404", "new", "/no-such-page"],
  ["paid-home", "paid", "/"], ["paid-block", "paid", `/browse/${block}?module=${mod}`], ["paid-topic", "paid", `/topic/${topic}`], ["paid-qbank", "paid", "/qbank"],
  ["paid-quiz-builder", "paid", "/quiz-builder"], ["paid-mocks", "paid", "/mocks"], ["paid-notes", "paid", "/notes"], ["paid-reader", "paid", `/read/note/${note}`, null, 5000],
  ["paid-plans", "paid", "/plans"], ["paid-review", "paid", "/bookmarks?show=mistakes"], ["paid-coverage", "paid", "/analytics?view=coverage"], ["paid-own-notes", "paid", "/bookmarks?show=notes"], ["paid-analytics", "paid", "/analytics"], ["paid-bookmarks", "paid", "/bookmarks"],
  ["flashcards", "new", "/flashcards"], ["planner", "new", "/planner"], ["planner-new-free", "new", "/planner/new"], ["topic-free", "new", `/topic/${topic}`], ["ai-history", "paid", `/topic/${topic}`, `${click("button.doctor")};setTimeout(() => document.querySelectorAll(".chat-side li button, .chat-side ul button")[0]?.click(), 3500)`, 6000, "view"], ["topic-master-revision", "paid", `/notes?kind=master&subject=${mine}`], ["analytics-topics", "paid", "/analytics?view=topics"],
  ["planner-gate", "new", "/planner/new", PLAN_GATE, 2500, "view"], ["quiz-gate", "new", "/quiz-builder", `document.querySelectorAll('main input[name="topic"]').forEach((x, i) => { if (i < 3) x.click(); });setTimeout(() => [...document.querySelectorAll('main button')].find((b) => /Create quiz/.test(b.innerText)).click(), 400)`, 3500, "view"],
  ["admin-structure", "admin", `/admin/content?topic=${topic}#topic-${topic}`], ["admin-note", "admin", `/admin/content/notes/${note}`], ["admin-note-new", "admin", `/admin/content/notes/new?topic=${topic}&kind=revision`], ["ospe", "new", "/ospe"], ["past-papers", "new", `/mocks?block=${block}&view=papers`],
  ["paid-flashcards", "paid", "/flashcards"], ["paid-flashcards-block", "paid", `/flashcards?block=${block}`], ["paid-flashcards-module", "paid", `/flashcards?block=${block}&module=${mod}`], ["study", "paid", `/flashcards/study?topic=${topic}`, null, 1500, "view"], ["study-answer", "paid", `/flashcards/study?topic=${topic}`, click(".study-card .btn-navy"), 1500, "view"],
  ["paid-planner", "paid", "/planner"], ["planner-new", "paid", "/planner/new"], ["planner-list", "paid", "/planner?view=list"], ["paid-ospe", "paid", "/ospe"],
  ["admin-flashcards", "admin", "/admin/content/flashcards"], ["admin-flashcards-new", "admin", "/admin/content/flashcards/new"],
  ["ai-panel", "paid", `/topic/${topic}`, click("button.doctor"), 2500, "view"],
  ["tutor", "paid", `/qbank/start?topic=${topic}&mode=tutor`, null, 1500, "view"],
  ["tutor-answered", "paid", `/qbank/start?topic=${topic}&mode=tutor`, click(".opts .opt"), 9000],
  ["tutor-notes", "paid", `/qbank/start?topic=${topic}&mode=tutor`, `[...document.querySelectorAll('.notes-closed button, .open-notes-m')].find((b) => b.offsetParent)?.click()`, 14000, "view"],
  ["practice", "paid", `/qbank/start?topic=${topic}&mode=practice`, click(".opts .opt"), 2000, "view"],
  ["confidence-saved", "paid", `/qbank/start?topic=${topic}&mode=practice`, `${click(".opts .opt")};setTimeout(() => document.querySelectorAll('.conf .chip')[2].click(), 3000);new Promise((r) => { const t = setInterval(() => { if (document.querySelector('.toast')) { clearInterval(t); r(); } }, 100); setTimeout(r, 20000); })`, 200, "view"],
  ["bookmark-saved", "paid", `/qbank/start?topic=${topic}&mode=tutor`, `[...document.querySelectorAll('.q-meta .icon-btn')].find((b) => /Bookmark/.test(b.title)).click();new Promise((r) => { const t = setInterval(() => { if (document.querySelector('.toast')) { clearInterval(t); r(); } }, 100); setTimeout(r, 20000); })`, 200, "view"],
  ["mock", "paid", "/mocks", `document.querySelector('main form button.btn-navy')?.click();new Promise((r) => { const t = setInterval(() => { if (document.querySelector('.opts')) { clearInterval(t); r(); } }, 100); setTimeout(r, 25000); })`, 1500, "view"],
  ["admin-home", "admin", "/admin"], ["admin-content", "admin", "/admin/content"], ["admin-mcqs", "admin", "/admin/content/mcqs"], ["admin-notes", "admin", "/admin/content/notes"], ["admin-check", "admin", "/admin/check"],
  ["admin-students", "admin", "/admin/students"], ["admin-payments", "admin", "/admin/students?tab=payments"], ["admin-settings", "admin", "/admin/settings"],
].filter(([n]) => !pick || pick.includes(n));
const need = new Set(SCREENS.map((s) => s[1]).filter(Boolean));

const temp = [], began = Date.now(); // stops by itself, so the temporary accounts are always removed
async function make(role) {
  const email = `cme.shot.${randomBytes(3).toString("hex")}@gmail.com`;
  const { data, error } = await svc.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: { name: role === "student" ? "Ayesha Khan" : "Sample Admin", whatsapp: "03001234567", college: "Sample College", university: "Sample University", year: "1st Year" } });
  if (error) throw error;
  if (role !== "student") await svc.from("profiles").update({ role }).eq("id", data.user.id);
  temp.push(data.user.id);
  return { id: data.user.id, email };
}
const who = {}, chats = [];
let chrome, ws, profile;
try {
  if (need.has("new")) who.new = await new Session(await make("student")).signIn();
  if (need.has("admin")) who.admin = await new Session(await make("superadmin")).signIn({ mfa: true });
  if (need.has("paid")) { const p = (await svc.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === "cme.seed.yearly@gmail.com"); who.paid = await new Session(p).signIn(); }

  // Two past chats for the picture of the history column; both are deleted again.
  if (SCREENS.some(([n]) => n === "ai-history")) for (const [i, question] of ["TEST What is a placeholder?", "TEST Yeh topic kis bare mein hai?"].entries()) { const c = (await svc.from("ai_conversations").insert({ student_id: who.paid.user.id, created_at: new Date(Date.now() - i * 864e5).toISOString() }).select("id").single()).data.id; chats.push(c); await svc.from("ai_messages").insert({ conversation_id: c, question, answer: "TEST answer for the picture only.", sources: [] }); }
  profile = mkdtempSync(join(tmpdir(), "cme-shots-"));
  chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((res, rej) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) res(m[0]); }); setTimeout(() => rej(new Error("chrome did not start")), 20000); });
  ws = new WebSocket(url); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const p = wait.get(m.id); wait.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { wait.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

  const run = async (device, person, part, parts) => {
    const mobile = device === "mobile";
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    const ev = async (expression) => (await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
    const [W, H] = mobile ? [390, 844] : (process.env.VIEW ?? "1440x900").split("x").map(Number); // VIEW=1366x630 checks a small laptop
    await s("Page.enable"); await s("Runtime.enable");
    await s("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: mobile ? 2 : 1, mobile });
    if (mobile) await s("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/150 Mobile Safari/537.36" });
    if (person) for (const [name, value] of Object.entries(who[person].jar)) await s("Network.setCookie", { name, value, url: BASE });
    for (const [name, , path, js, ms = 700, mode] of SCREENS.filter((x) => (x[1] ?? "") === (person ?? "")).filter((_, i) => i % parts === part)) {
      if (Date.now() - began > 70000) { console.log(`${device} ${name} NOT TAKEN, out of time`); continue; }
      for (let go = 1; go <= 2; go++) try { // a dropped connection to Supabase gets another try
        await s("Page.navigate", { url: "about:blank" });
        await s("Page.navigate", { url: BASE + path });
        for (let i = 0; i < 240; i++) { await sleep(250); if (await ev("location.href !== 'about:blank' && document.readyState === 'complete' && !document.querySelector('.sk')").catch(() => false)) break; }
        if (person && await ev("location.pathname === '/login' || !!document.querySelector('.sk') || document.body.innerText.includes('This page did not load') || location.protocol === 'chrome-error:'")) throw new Error("page did not load");
        await sleep(js ? 1500 : 600);
        await ev("document.head.insertAdjacentHTML('beforeend','<style>nextjs-portal{display:none!important}*,*::before,*::after{animation:none!important}</style>')");
        if (["admin-students", "admin-payments", "admin-settings"].includes(name)) await ev("document.head.insertAdjacentHTML('beforeend','<style>table.t tbody,.person,.log{filter:blur(6px)}</style>')"); // real people: never in a saved picture
        if (js) await ev(js);
        await sleep(ms);
        const h = mode === "view" ? H : Math.min(2600, Math.max(H, await ev("document.documentElement.scrollHeight")));
        if (h > H && person) await s("Emulation.setDeviceMetricsOverride", { width: W, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }).then(() => sleep(250)); // so the anchored sidebar covers the whole picture
        const over = await ev("document.documentElement.scrollWidth - innerWidth");
        if (!mobile && person === "new" && h === H) { const low = await ev("Math.round(document.querySelector('.plan-chip')?.getBoundingClientRect().bottom ?? 0)"); if (low > H) console.log(`${name}: profile row ends ${low - H}px below the screen`); }
        await ev("Promise.race([Promise.all([...document.images].filter((i) => i.getClientRects().length && !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 6000))])");
        const bad = await ev(RULES); if (bad) console.log(`  ${device} ${name}: ${bad}`);
        const soft = await ev(SHARP); if (soft) console.log(`  ${device} ${name}:\n    ${soft}`);
        const { data } = await s("Page.captureScreenshot", { format: "webp", quality: 72, captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: h, scale: 1 } });
        writeFileSync(join(OUT, `${name}-${device}.webp`), Buffer.from(data, "base64"));
        if (h > H && person) await s("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: mobile ? 2 : 1, mobile });
        console.log(`${device} ${name} ${h}px${over > 0 ? `  SIDEWAYS SCROLL ${over}px` : ""}`);
        break;
      } catch (e) { if (go === 2) console.log(`${device} ${name} FAILED ${e.message}`); }
    }
    await send("Target.disposeBrowserContext", { browserContextId });
  };
  await Promise.all([null, "new", "paid", "admin"].filter((p) => p === null || need.has(p)).map(async (p) => { const parts = p === "new" || p === "paid" ? 3 : 1; await Promise.all(Array.from({ length: parts }, (_, i) => [run("desktop", p, i, parts), run("mobile", p, i, parts)]).flat()); }));
} finally {
  ws?.close(); chrome?.kill(); await sleep(800);
  if (profile) try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.log("Chrome kept its temporary folder:", profile); }
  if (chats.length) await svc.from("ai_conversations").delete().in("id", chats);
  for (const u of temp) { const r = await svc.auth.admin.deleteUser(u); if (r.error) console.log("temporary user kept:", u, r.error.message); }
}
process.exit(0);

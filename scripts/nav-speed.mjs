// How fast one screen follows another, measured in a real browser the way a student clicks (pointer over the link, a short moment, press).
//   BASE=https://… node scripts/nav-speed.mjs [desktop|mobile]
// highlight = until the menu marks the chosen page; empty = time with a skeleton or a faded page on screen; ready = until the new heading and content stand there.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, mkUser, rmUser, Session, svc } from "./live-lib.mjs";

const phone = process.argv[2] === "mobile", sleep = (ms) => new Promise((r) => setTimeout(r, ms)), CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const TOUR = phone ? ["/qbank", "/notes", "/", "/qbank", "/notes", "/"] : ["/browse", "/qbank", "/quiz-builder", "/notes", "/flashcards", "/mocks", "/ospe", "/bookmarks", "/analytics", "/planner", "/settings", "/contact", "/", "/browse", "/notes", "/analytics", "/"];
const u = await mkUser("nav"), profile = mkdtempSync(join(tmpdir(), "cme-nav-")); let chrome, ws;
try {
  await svc.from("subscriptions").insert({ student_id: u.id, plan: "yearly", status: "active", starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 9e8).toISOString() });
  const jar = (await new Session(u).signIn()).jar;
  chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((res) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) res(m[0]); }); });
  ws = new WebSocket(url); await new Promise((r) => { ws.onopen = r; }); let id = 0; const w = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { w.get(m.id)?.(m.result ?? m.error); w.delete(m.id); } };
  const send = (method, params = {}, sessionId) => new Promise((r) => { w.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId), ev = async (x) => (await s("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.value;
  await s("Page.enable"); await s("Runtime.enable"); await s("Network.enable");
  await s("Emulation.setDeviceMetricsOverride", phone ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  for (const [name, value] of Object.entries(jar)) await s("Network.setCookie", { name, value, url: BASE });
  await s("Page.navigate", { url: BASE + "/" }); for (let i = 0; i < 80; i++) { await sleep(250); if (await ev("document.readyState==='complete'&&!!document.querySelector('main h1')&&!document.querySelector('.sk')").catch(() => 0)) break; } await sleep(1500);
  const rows = [], nav = phone ? ".bottom-nav > a" : ".sidebar .nav-link";
  for (const to of TOUR) {
    const at = JSON.parse(await ev(`(()=>{const a=[...document.querySelectorAll('${nav}')].find(x=>x.getAttribute('href')==='${to}'),b=a.getBoundingClientRect();
      window.__m=null;const old=document.querySelector('main h1')?.textContent;
      a.addEventListener('click',()=>{const t0=performance.now(),m={highlight:null,empty:0,ready:null};let last=t0;const f=()=>{const n=performance.now(),on=a.getAttribute('aria-current');if(on&&m.highlight===null)m.highlight=n-t0;
        const main=document.querySelector('main'),sk=[...document.querySelectorAll('.sk')].some(x=>x.getClientRects().length),h=[...document.querySelectorAll('main h1')].find(x=>x.getClientRects().length),op=[main,...main.querySelectorAll('.screen, .screen > *')].reduce((q,e)=>Math.min(q,+getComputedStyle(e).opacity),1),bare=sk||!h||op<.95;
        if(bare)m.empty+=n-last;last=n;if(location.pathname==='${to}'&&h&&h.textContent!==old&&!bare&&m.ready===null){m.ready=n-t0;window.__m=m;return;}if(n-t0<12000)requestAnimationFrame(f);else window.__m=m;};requestAnimationFrame(f);},{once:true,capture:true});
      return JSON.stringify([b.x+b.width/2,b.y+b.height/2])})()`));
    const mouse = (type) => s("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 });
    if (!phone) { await mouse("mouseMoved"); await sleep(120); } await mouse("mousePressed"); await sleep(70); await mouse("mouseReleased");
    let m = null; for (let i = 0; i < 260 && !m; i++) { await sleep(50); m = await ev("window.__m"); }
    rows.push({ to, ...m }); await sleep(900);
  }
  const mid = (k) => { const v = rows.map((r) => r[k] ?? 12000).sort((a, b) => a - b); return `${Math.round(v[Math.floor(v.length / 2)])} ms (slowest ${Math.round(v.at(-1))})`; };
  for (const r of rows) console.log(r.to.padEnd(15), ["highlight", "empty", "ready"].map((k) => `${k} ${r[k] === null || r[k] === undefined ? "—" : Math.round(r[k])}`.padEnd(17)).join(""));
  console.log(`\n${phone ? "phone" : "desktop"} median: highlight ${mid("highlight")}, empty ${mid("empty")}, ready ${mid("ready")}`);
} finally { ws?.close(); chrome?.kill(); await rmUser(u); await sleep(600); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.log("Chrome kept its temporary folder:", profile); } }
process.exit(0);

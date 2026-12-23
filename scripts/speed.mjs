// Speed on a mid-range phone: 390px, CPU slowed 4x, 9 Mbps with 80 ms delay, empty cache. Needs a production build on BASE.
//   node scripts/speed.mjs [label]     prints one line per screen: JS sent, first and largest paint, blocked time, layout shift, frame rate while scrolling
// Server time depends on this PC's link to Supabase, so paints are shown after the first byte arrived.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, Session, svc } from "./live-lib.mjs";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const topic = (await svc.from("topics").select("id").eq("title", "TEST Topic One").single()).data.id;
const note = (await svc.from("notes").select("id").eq("topic_id", topic).eq("kind", "master").like("title", "TEST Master Notes — Topic%").single()).data.id;
const PAGES = [["login", null, "/login"], ["dashboard", 1, "/"], ["curriculum", 1, "/browse"], ["topic", 1, `/topic/${topic}`], ["plans", 1, "/plans"], ["reader", 1, `/read/note/${note}`], ["tutor", 1, `/qbank/start?topic=${topic}&mode=tutor`]];
const p = (await svc.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === "cme.seed.yearly@gmail.com");
const jar = (await new Session(p).signIn()).jar;

const profile = mkdtempSync(join(tmpdir(), "cme-speed-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", ...(process.env.GPU ? [] : ["--enable-unsafe-swiftshader"]), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
try {
  const url = await new Promise((res, rej) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) res(m[0]); }); setTimeout(() => rej(new Error("chrome did not start")), 20000); });
  const ws = new WebSocket(url); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map(); let js = 0, all = 0; const types = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data);
    if (m.id) { const q = wait.get(m.id); wait.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); }
    if (m.method === "Network.responseReceived") types.set(m.params.requestId, m.params.type);
    if (m.method === "Network.loadingFinished") { all += m.params.encodedDataLength; if (types.get(m.params.requestId) === "Script") js += m.params.encodedDataLength; } };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { wait.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  console.log(`${process.argv[2] ?? ""}\nscreen       JS KB  all KB  FCP ms  LCP ms  blocked ms  shift  fps`);
  for (const [name, person, path] of PAGES) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, q) => send(m, q, sessionId);
    const ev = async (expression) => (await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
    await s("Page.enable"); await s("Network.enable");
    await s("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await s("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/150 Mobile Safari/537.36" });
    await s("Network.emulateNetworkConditions", { offline: false, latency: 80, downloadThroughput: 9e6 / 8, uploadThroughput: 2e6 / 8 });
    await s("Emulation.setCPUThrottlingRate", { rate: 4 });
    if (person) for (const [n, value] of Object.entries(jar)) await s("Network.setCookie", { name: n, value, url: BASE });
    await s("Page.addScriptToEvaluateOnNewDocument", { source: `window.__m={lcp:0,cls:0,tbt:0};new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__m.cls+=e.value}).observe({type:'layout-shift',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())__m.tbt+=Math.max(0,e.duration-50)}).observe({type:'longtask',buffered:true});` });
    js = 0; all = 0;
    await s("Page.navigate", { url: BASE + path });
    for (let i = 0; i < 160; i++) { await sleep(250); if (await ev("location.href!=='about:blank'&&document.readyState==='complete'&&!document.querySelector('.sk')").catch(() => false)) break; }
    await sleep(3500);
    const m = await ev(`(()=>{const n=performance.getEntriesByType('navigation')[0].responseStart,f=performance.getEntriesByName('first-contentful-paint')[0]?.startTime??0;return {fcp:f-n,lcp:__m.lcp-n,tbt:__m.tbt,cls:__m.cls}})()`);
    const fps = await ev(`new Promise(r=>{let n=0,t0=performance.now();const f=t=>{n++;scrollBy(0,6);t-t0<2000?requestAnimationFrame(f):r(Math.round(n/((t-t0)/1000)))};requestAnimationFrame(f)})`);
    console.log(name.padEnd(12), String(Math.round(js / 1024)).padStart(5), String(Math.round(all / 1024)).padStart(7), String(Math.round(m.fcp)).padStart(7), String(Math.round(m.lcp)).padStart(7), String(Math.round(m.tbt)).padStart(11), m.cls.toFixed(3).padStart(6), String(fps).padStart(4));
    await send("Target.disposeBrowserContext", { browserContextId });
  }
  ws.close();
} finally { chrome.kill(); await sleep(800); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome may still hold a file; the folder is in Temp */ } }
process.exit(0);

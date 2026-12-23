// Is the dashboard readable when its tab was opened in the background (or the window was covered) while it loaded?
// A real, off-screen Chrome window: tab 1 stays in front, the dashboard loads in tab 2 behind it. Browsers do not paint
// hidden tabs, so anything waiting for an animation frame waits too. Also times plain visible loads.
//   node scripts/live-hidden-tab.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, Session, done, mkUser, ok, rmUser } from "./live-lib.mjs";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const user = await mkUser("hidden"), who = await new Session(user).signIn(), profile = mkdtempSync(join(tmpdir(), "cme-hidden-"));
const chrome = spawn(CHROME, ["--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--window-position=-2400,0", "--window-size=1440,900", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
let ws;
try {
  const url = await new Promise((res, rej) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) res(m[0]); }); setTimeout(() => rej(new Error("chrome did not start")), 20000); });
  ws = new WebSocket(url); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m.result ?? { error: m.error }); wait.delete(m.id); } };
  const send = (method, params = {}, sessionId) => new Promise((res) => { wait.set(++id, res); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetInfos } = await send("Target.getTargets"), front = targetInfos.find((t) => t.type === "page").targetId;
  const { targetId } = await send("Target.createTarget", { url: "about:blank", background: true });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId), ev = async (expression) => (await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await s("Page.enable"); await s("Runtime.enable");
  for (const [name, value] of Object.entries(who.jar)) await s("Network.setCookie", { name, value, url: BASE });
  // what a person would see: is the heading in the page, and is anything around it transparent or hidden?
  const seen = `(() => { const h = document.querySelector('.sheet h1'); let o = 1; for (let e = h ?? document.querySelector('.screen'); e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return JSON.stringify({ state: document.visibilityState, heading: !!h, opacity: +o.toFixed(2) }); })()`;
  const load = async () => { await s("Page.navigate", { url: "about:blank" }); const t = Date.now(); await s("Page.navigate", { url: BASE + "/" }); return t; };

  await send("Target.activateTarget", { targetId });
  const times = [];
  for (let i = 0; i < 8; i++) { const t = await load(); let x; do { await sleep(50); x = JSON.parse(await ev(seen).catch(() => null) ?? "{}"); } while (!(x.heading && x.opacity > .9) && Date.now() - t < 30000); times.push(Date.now() - t); }
  ok("8 visible loads show the dashboard", times.every((t) => t < 8000), `${times.join(", ")} ms`);

  await send("Target.activateTarget", { targetId: front });
  await load(); await sleep(27000);
  const hidden = JSON.parse(await ev(seen));
  ok("the tab really was in the background", hidden.state === "hidden");
  ok("dashboard is in place after 27 s in the background", hidden.heading && hidden.opacity === 1, JSON.stringify(hidden));
  await send("Target.activateTarget", { targetId }); await sleep(120);
  console.log("     120 ms after coming to the front:", await ev(seen));
} finally { ws?.close(); chrome.kill(); await sleep(800); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.log("Chrome kept its temporary folder:", profile); } await rmUser(user); }
done();

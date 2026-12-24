// What one press on a menu entry or tab costs a person who has been reading the open page: time to the new page, to its pictures, and the requests behind it.
//   BASE=https://… node scripts/nav-click.mjs student | admin | phone | stale     ("stale" waits 125 s on a page first, longer than a fetched page is kept)
import { BASE, mkUser, rmUser, openBrowser, Session, svc } from "./live-lib.mjs";
const who = process.argv[2] ?? "student", phone = who === "phone", admin = who === "admin", u = await mkUser("click", admin ? "superadmin" : "student"), b = await openBrowser();
const TOUR = admin ? ["/admin/content", "/admin/content/mcqs", "/admin/content/notes", "/admin/content/flashcards", "/admin/content/preview", "/admin/check", "/admin/students", "/admin/settings", "/admin"]
  : phone ? ["/qbank", "/notes", "/"] : who === "stale" ? ["/browse"] : ["/browse", "/qbank", "/quiz-builder", "/notes", "/flashcards", "/mocks", "/ospe", "/bookmarks", "/analytics", "/planner", "/settings", "/contact", "/"];
try {
  if (!admin) await svc.from("subscriptions").insert({ student_id: u.id, plan: "yearly", ends_at: new Date(Date.now() + 9e8).toISOString(), reason: "TEST nav-click" });
  if (phone) { await b.size(390, 844, true); await b.send("Emulation.setTouchEmulationEnabled", { enabled: true }); }
  await b.as(await new Session(u).signIn({ mfa: admin })); await b.js("1"); await b.open(admin ? "/admin" : "/"); await b.sleep(who === "stale" ? 125000 : 3000);
  const count = () => b.js("performance.getEntriesByType('resource').filter((x) => /_rsc=/.test(x.name)).length"); await b.js("performance.setResourceTimingBufferSize(5000)");
  console.log("requests for other pages after the first screen:", await count()); if (process.env.LIST) console.log((await b.js("performance.getEntriesByType('resource').filter((x) => /_rsc=/.test(x.name)).map((x) => `${x.name.replace(location.origin, '')} ${Math.round(x.startTime)} +${Math.round(x.duration)} ${x.transferSize}`)")).join("\n")); const ready = [], pics = [];
  for (const to of process.env.LIST ? TOUR.slice(0, 1) : TOUR) {
    const was = await count(), at = JSON.parse(await b.js(`(() => { const a = [...document.querySelectorAll('.sidebar a.nav-link, .tabs a, .bottom-nav > a')].find((x) => x.getAttribute('href') === '${to}' && x.getClientRects().length), r = a.getBoundingClientRect(), old = document.querySelector('main').innerText; window.__m = null;
      a.addEventListener('click', () => { const t0 = performance.now(); let page, busy = 0; const f = () => { const t = performance.now() - t0; if ([...document.querySelectorAll('.nav-pulse, .link-pending')].some((x) => getComputedStyle(x).opacity > .2) || document.querySelector('.waiting')) busy ||= t; if (!page && location.pathname === '${to}' && document.querySelector('main h1') && !document.querySelector('.waiting') && document.querySelector('main').innerText !== old) page = t; if (page && [...document.querySelectorAll('main img')].filter((i) => i.getClientRects().length && i.getBoundingClientRect().top < innerHeight).every((i) => i.complete)) { window.__m = { page, pics: t, busy }; return; } if (t < 12000) requestAnimationFrame(f); else window.__m = { page: 12000, pics: 12000, busy }; }; requestAnimationFrame(f); }, { once: true, capture: true });
      return JSON.stringify([r.x + r.width / 2, r.y + r.height / 2]); })()`));
    if (phone) { await b.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at[0], y: at[1] }] }); await b.sleep(70); await b.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
    else { const m = (type, x = at[0], y = at[1]) => b.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }); await m("mouseMoved", 125, 450); await b.sleep(200); await m("mouseMoved"); await b.sleep(150); await m("mousePressed"); await b.sleep(60); await m("mouseReleased"); }
    await b.until("window.__m", 13000); const r = await b.js("window.__m"); await b.sleep(1300); ready.push(r.page); pics.push(r.pics);
    console.log(to.padEnd(28), `page ${Math.round(r.page)} ms`.padEnd(15), `with pictures ${Math.round(r.pics)} ms`.padEnd(24), `loading sign ${r.busy ? `after ${Math.round(r.busy)} ms` : "never shown"}`.padEnd(30), `requests ${(await count()) - was}`);
  }
  const mid = (v) => Math.round([...v].sort((x, y) => x - y)[Math.floor(v.length / 2)]); console.log(`${who}, middle value: page ${mid(ready)} ms (slowest ${Math.round(Math.max(...ready))}), with pictures ${mid(pics)} ms; script errors: ${b.errors.length}${b.errors[0] ? ` ${b.errors[0].slice(0, 200)}` : ""}`);
} finally { await b.close(); await rmUser(u); }
process.exit(0);

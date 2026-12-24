// Live proof: a Monthly student flips flashcards in 3D with mouse, touch and Space, and grades them. Reads one topic of the team, changes nothing in it.
//   node scripts/live-flip.mjs ["topic title"]            BASE=https://... checks the live site
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { BASE, PASS, Session, done, ok, openBrowser, rmUser, svc } from "./live-lib.mjs";

const TITLE = process.argv[2] ?? "TEST Cell Membrane", OUT = join("docs", "flip-2026-12-24"); mkdirSync(OUT, { recursive: true }); let b, u;
try {
  const { data, error } = await svc.auth.admin.createUser({ email: `cme.shot.${randomBytes(3).toString("hex")}@gmail.com`, password: PASS, email_confirm: true, user_metadata: { name: "Sample Student", whatsapp: "03001234567", college: "Sample College", university: "Sample University", year: "1st Year" } });
  if (error) throw error; u = { id: data.user.id, email: data.user.email };
  const sub = await svc.from("subscriptions").insert({ student_id: u.id, plan: "monthly", ends_at: new Date(Date.now() + 30 * 864e5).toISOString(), reason: "live-flip" }); if (sub.error) throw sub.error;
  const topic = (await svc.from("topics").select("id").eq("title", TITLE).single()).data.id, cards = (await svc.from("flashcards").select("id,front,back").eq("topic_id", topic).eq("status", "published")).data; if (cards.length < 3) throw new Error("needs 3 cards");
  const S = await new Session(u).signIn(), flat = (s) => s.replace(/\s+/g, " ").trim(), reviews = async () => (await svc.from("flashcard_reviews").select("*").eq("student_id", u.id)).data;
  b = await openBrowser(); await b.as(S);
  const text = async () => flat(await b.js("document.querySelector('.study-card')?.innerText ?? ''")), now = async () => { const t = await text(); return cards.find((c) => t.includes(flat(c.front))); };
  const turn = () => b.js("(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector('.flip-in')).transform); return { cos: +m.m11.toFixed(3), y: +m.m42.toFixed(1) }; })()"), at = () => b.js("(() => { const r = document.querySelector('.flip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: Math.min(r.y + r.height / 2, innerHeight - 80), top: r.y, h: r.height }; })()");
  const ready = () => b.until("document.querySelector('.study-card[aria-busy=false] .flip')"), rates = () => b.js("(() => { const s = getComputedStyle(document.querySelector('.rates')); return s.visibility === 'visible' && s.opacity === '1' && !document.querySelector('.rate').disabled; })()"), show = () => b.js("getComputedStyle(document.querySelector('.study-do > .btn')).display !== 'none'");
  const mouse = async (type, p) => b.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }), click = async (p) => { await mouse("mousePressed", p); await mouse("mouseReleased", p); };
  const tap = async (p) => { await b.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] }); await b.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  const space = async () => { for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: " ", code: "Space", windowsVirtualKeyCode: 32, ...(type === "keyDown" && { text: " " }) }); };
  /** The turn, noted by the page itself frame by frame, so a slow connection to the browser cannot hide it. */
  const watch = () => b.js("(() => { const e = document.querySelector('.flip-in'), t0 = performance.now(); window.__turn = []; const f = () => { window.__turn.push(new DOMMatrix(getComputedStyle(e).transform).m11); if (performance.now() - t0 < 1500) requestAnimationFrame(f); }; f(); })()");
  const seen = () => b.js("(() => { const mid = window.__turn.filter((c) => c > -0.98 && c < 0.98); return { mid: mid.length, smooth: mid.every((c, i) => !i || Math.sign(mid.at(-1) - mid[0]) * (c - mid[i - 1]) >= -0.001) }; })()");
  /** The saved date must be the one printed on the button ("10 min", "1 day", "3 days"); a day starts at midnight in Pakistan. */
  const day = (d) => Math.floor((new Date(d).getTime() + 5 * 36e5) / 864e5), fits = (label, due) => { const [k, unit] = label.split(" "); return unit === "min" ? Math.abs((new Date(due) - Date.now()) / 6e4 - k) < 2 : /^days?$/.test(unit) && day(due) - day(Date.now()) === Number(k); };
  const rate = async (name) => { const c = await now(), was = await reviews(), label = await b.js(`[...document.querySelectorAll('.rate')].find((x) => x.innerText.trim().startsWith('${name}')).querySelector('small').innerText`); ok(`${name} is pressed`, await b.press(name)); await b.until("!document.querySelector('.flip.turned')"); await ready(); await b.sleep(150); const r = (await reviews()).find((x) => x.card_id === c.id), old = was.find((x) => x.card_id === c.id); ok(`${name}: saved, due when the button said`, !!r && r.reps === (old?.reps ?? 0) + 1 && fits(label, r.due_at), `${label}: ${r?.due_at}`); return c; };
  const open = async () => { await b.open(`/flashcards/study?topic=${topic}`); await ready(); await b.sleep(500); };

  // ---- computer, mouse ----
  await open(); let c = await now(); ok("computer: the front shows the question only", !!c && !(await text()).includes(flat(c.back)) && (await turn()).cos === 1, c?.front.slice(0, 60)); ok("no grading buttons before the flip, Show answer instead", !(await rates()) && await show()); await b.shot(join(OUT, "front.webp"));
  ok("built as a 3D card: perspective, two faces back to back", await b.js("(() => { const g = (s, p) => getComputedStyle(document.querySelector(s))[p]; return parseFloat(g('.flip', 'perspective')) > 0 && g('.flip-in', 'transformStyle') === 'preserve-3d' && [...document.querySelectorAll('.flip-face')].every((f) => getComputedStyle(f).backfaceVisibility === 'hidden') && document.querySelectorAll('.flip-face').length === 2; })()"));
  const p = await at(), shade = () => b.js("getComputedStyle(document.querySelector('.flip-face')).boxShadow"), flatShade = await shade(); await mouse("mouseMoved", p); await b.sleep(750); ok("hover: the card lifts and its shadow grows", (await turn()).y === -5 && (await shade()) !== flatShade, `${(await turn()).y} px`);
  const size = (await at()).h; await watch(); await click(p); await b.sleep(230); await b.shot(join(OUT, "turning.webp")); await b.sleep(1300); let s = await seen(); ok("click: the card turns over through the half-way positions, in one direction", s.mid >= 5 && s.smooth && (await turn()).cos === -1, `${s.mid} frames between the two sides`);
  ok("the back shows the answer", (await text()).includes(flat(c.back)), c.back.slice(0, 60)); ok("the four grading buttons appear", await rates() && !(await show())); ok("the card keeps its size", (await at()).h === size); await b.shot(join(OUT, "back.webp"));
  await click(p); await b.sleep(1100); ok("a second click turns it back; grading stays", (await turn()).cos === 1 && await rates()); await click(p); await b.sleep(900);
  await watch(); await rate("Good"); let d = await now(); ok("the next card starts on its front, its answer never shown", !!d && d.id !== c.id && (await turn()).cos === 1 && !(await text()).includes(flat(d.back)) && !(await rates()));

  // ---- keyboard ----
  await watch(); await space(); await b.sleep(1300); s = await seen(); ok("Space flips the card with the same turn", s.mid >= 5 && (await turn()).cos === -1 && (await text()).includes(flat(d.back)), `${s.mid} frames`); await space(); await b.sleep(900); ok("Space flips it back", (await turn()).cos === 1); await space(); await b.sleep(900);
  await rate("Hard");

  // ---- reduced motion ----
  await b.motion("reduce"); await open(); const e = await now(); await mouse("mouseMoved", { x: 5, y: 5 }); await mouse("mouseMoved", await at()); await b.sleep(150); const still = (await turn()).y === 0; await watch(); await click(await at()); await b.sleep(600); s = await seen(); ok("reduced motion: no lift, no turning, the answer is simply there", still && s.mid <= 1 && (await turn()).cos === -1 && (await text()).includes(flat(e.back)) && await rates(), `${s.mid} frames between`); await b.motion("no-preference");

  // ---- phone, touch ----
  await b.size(390, 844, true); await b.send("Emulation.setTouchEmulationEnabled", { enabled: true }); await open(); c = await now(); await b.shot(join(OUT, "phone-front.webp"));
  await watch(); await tap(await at()); await b.sleep(230); await b.shot(join(OUT, "phone-turning.webp")); const wide = await b.js("document.documentElement.scrollWidth - innerWidth"); await b.sleep(1300); s = await seen(); ok("phone: a tap turns the card in 3D", s.mid >= 5 && (await turn()).cos === -1 && (await text()).includes(flat(c.back)), `${s.mid} frames`); ok("phone: nothing slides sideways, not even while turning", wide <= 0 && await b.js("document.documentElement.scrollWidth <= innerWidth"));
  ok("phone: the grading buttons are on the screen, big enough to tap", await rates() && await b.js("[...document.querySelectorAll('.rate')].every((x) => { const r = x.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth; })")); await b.shot(join(OUT, "phone-back.webp"));
  await rate("Again"); await b.until("document.querySelector('.study-card')"); ok("Again brings the card back, on its front", (await now())?.id === c.id && (await turn()).cos === 1); await tap(await at()); await b.sleep(1100); const last = await now(), easy = await b.js("document.querySelector('.r4 small').innerText"); ok("Easy ends the set", await b.press("Easy") && await b.until("document.querySelector('.study-end')")); const r = (await reviews()).find((x) => x.card_id === last.id); ok("Easy: saved, due when the button said", fits(easy, r.due_at), `${easy}: ${r.due_at}`);
  ok("three cards, each started once today", (await reviews()).length === 3); ok("no script error in the browser", !b.errors.length, b.errors[0]);
} catch (e) { ok("the run finished", false, e.stack); } finally { await b?.close(); if (u) await rmUser(u); }
console.log(BASE); done();

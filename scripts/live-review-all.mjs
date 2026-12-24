// Live proof: "Review all" goes through every card of a topic and changes nothing; the header of normal study counts at once; the card is a real 3D turn.
//   node scripts/live-review-all.mjs                BASE=https://... checks the live site. Reads one topic of the team, changes nothing in it.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { BASE, Session, done, mkStudent, ok, openBrowser, rmUser, svc } from "./live-lib.mjs";

const TITLE = "TEST Cell Membrane", OUT = join("docs", "run-2026-12-24"), users = []; mkdirSync(OUT, { recursive: true }); let b;
try {
  const { id: topic, subject_id } = (await svc.from("topics").select("id,subject_id").eq("title", TITLE).single()).data, cards = (await svc.from("flashcards").select("id,front,back").eq("topic_id", topic).eq("status", "published").order("published_at").order("id")).data;
  const add = async (plan) => { const u = await mkStudent(plan); users.push(u); return new Session(u).signIn(); }, flat = (s) => s.replace(/\s+/g, " ").trim(), url = `/flashcards/review?topic=${topic}`;
  const F = await add("free"), M = await add("monthly"), me = users[1].id; b = await openBrowser(); const { js, until, sleep } = b;
  const mine = async () => JSON.stringify((await svc.from("flashcard_reviews").select("*").eq("student_id", me).order("card_id")).data);
  // ---- Free ----
  let r = await F.get(url); ok("Free: the address of Review all goes to Plans, no card text", /\/plans/.test(r.loc ?? "") && !cards.some((c) => r.text.includes(c.front)), r.loc); await b.as(F); await b.open(`/flashcards?subject=${subject_id}`); ok("Free: the topic list has no Review all link", !(await js("[...document.querySelectorAll('main a')].some((x) => /Review all/.test(x.innerText))")));

  await b.as(M); const text = async () => flat(await js("document.querySelector('.study-card')?.innerText ?? ''")), cos = () => js("new DOMMatrix(getComputedStyle(document.querySelector('.flip-in')).transform).m11"), key = async (k, code, vk) => { for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, ...(type === "keyDown" && k === " " && { text: " " }) }); }, space = () => key(" ", "Space", 32), right = () => key("ArrowRight", "ArrowRight", 39);
  const strip = async () => flat(await js("document.querySelector('.study-strip').innerText")), ready = () => until("document.querySelector('.study-card[aria-busy=false] .flip')");
  // ---- normal study: the header counts at once ----
  await b.open(`/flashcards/study?topic=${topic}`); await ready(); ok("study: the header starts at 0 studied", new RegExp(`0 of ${cards.length} studied`).test(await strip()), await strip()); await b.click(".flip"); await until("!document.querySelector('.rate').disabled && getComputedStyle(document.querySelector('.rates')).visibility === 'visible'"); await sleep(400); await b.press("Good"); ok("study: the studied count goes up right after grading, without a reload", await until(`/1 of ${cards.length} studied/.test(document.querySelector('.study-strip').innerText)`), await strip()); await b.shot(join(OUT, "study-header.webp"));
  await ready(); await sleep(700); await b.click('.study-card header [aria-pressed]'); await sleep(1500); await space(); await sleep(900); ok("study: Space turns the card also right after a button was clicked, and does not press it again", Math.round(await cos()) === -1 && (await js("document.querySelector('.study-card header [aria-pressed]').getAttribute('aria-pressed')")) === "true", JSON.stringify([await cos(), await js("document.querySelector('.study-card header [aria-pressed]').getAttribute('aria-pressed')")]));
  await svc.from("flashcard_reviews").delete().eq("student_id", me).is("last_at", null); await svc.from("flashcard_reviews").update({ due_at: new Date(Date.now() - 1000).toISOString() }).eq("student_id", me); const before = await mine(); ok("one card is now due, two are new", JSON.parse(before).length === 1);

  for (const phone of [false, true]) {
    const who = phone ? "phone 390" : "computer 1440"; await b.size(phone ? 390 : 1440, phone ? 844 : 900, phone);
    await b.open(`/flashcards?subject=${subject_id}`); const has = await js(`(() => { const a = document.querySelector('main a[href="${url}"]'); a?.click(); return a?.innerText.trim(); })()`); ok(`${who}: the topic has Review all beside Study`, /^Review all/.test(has ?? ""), has); await until("document.querySelector('.study.browse .flip')"); await sleep(900);
    ok(`${who}: no grading buttons, no mark button`, !(await js("!!document.querySelector('.rate, .rates, [aria-pressed]')")) && !/Again|Hard|Good|Easy/.test(await js("document.querySelector('.study').innerText"))); ok(`${who}: nothing slides sideways`, await js("document.documentElement.scrollWidth <= innerWidth")); await b.shot(join(OUT, `review-all-${phone ? "phone" : "desk"}.webp`));
    const met = []; for (let i = 0; i < cards.length; i++) {
      const c = cards[i], t = await text(); if (!t.includes(flat(c.front)) || t.includes(flat(c.back)) || (await cos()) !== 1) break; if (!new RegExp(`Card ${i + 1} of ${cards.length}`).test(await strip())) break;
      i % 2 ? await space() : await b.click(".flip"); await sleep(1000); if (!(await text()).includes(flat(c.back)) || Math.round(await cos()) !== -1) break; met.push(c.id);
      if (i === 0) { await space(); await sleep(900); ok(`${who}: the card flips back too`, (await cos()) === 1); }
      phone || i === 0 ? await b.click('[aria-label="Next card"]') : await right(); await until(`!document.querySelector('.flip') || document.querySelector('.study-strip').innerText.includes('Card ${i + 2} of')`); await sleep(500);
    }
    ok(`${who}: every card once, in order, each starting on its question`, met.length === cards.length, `${met.length} of ${cards.length}`); ok(`${who}: the end says nothing was changed`, await until("/revision only/.test(document.querySelector('.study-end')?.innerText ?? '')")); await b.shot(join(OUT, `review-all-end-${phone ? "phone" : "desk"}.webp`));
    await b.press("Start again"); await ready(); await sleep(400); await b.click('[aria-label="Next card"]'); await until("/Card 2 of/.test(document.querySelector('.study-strip').innerText)"); await sleep(400); await b.click('[aria-label="Previous card"]'); ok(`${who}: Start again and Previous work`, await until("/Card 1 of/.test(document.querySelector('.study-strip').innerText)") && (await text()).includes(flat(cards[0].front)));
    ok(`${who}: after Review all every saved date, interval and count is the same to the letter`, (await mine()) === before);
  }
  await b.size(); await b.open(`/flashcards/study?topic=${topic}`); await ready(); ok("normal study is as before: the due card first, today's new cards untouched", (await text()).includes(flat(cards.find((c) => c.id === JSON.parse(before)[0].card_id).front)) && !/\bNew\b/.test(await js("document.querySelector('.study-card header').innerText")) && /1 Due today/.test(await strip()), await strip());

  // ---- the turn itself ----
  ok("built with CSS 3D only: perspective 1000px, preserve-3d, both faces hide their back", await js("(() => { const g = (s, p) => getComputedStyle(document.querySelector(s))[p]; return g('.flip', 'perspective') === '1000px' && g('.flip-in', 'transformStyle') === 'preserve-3d' && [...document.querySelectorAll('.flip-face')].every((f) => getComputedStyle(f).backfaceVisibility === 'hidden') && getComputedStyle(document.querySelector('.flip-in')).transitionDuration === '0.6s' && getComputedStyle(document.querySelector('.flip-in')).transitionTimingFunction === 'cubic-bezier(0.4, 0, 0.2, 1)' && !document.querySelector('canvas'); })()"));
  for (const phone of [false, true]) {
    await b.size(phone ? 390 : 1440, phone ? 844 : 900, phone); await b.open(`/flashcards/study?topic=${topic}`); await ready(); await sleep(500);
    // Depth: while it turns, the edge near the eye is drawn taller than the far edge. A flat squeeze keeps both the same. Measured on thin marks laid on the two edges of the front.
    await js("(() => { const f = document.querySelector('.flip-face'); for (const s of ['left', 'right']) { const i = document.createElement('i'); i.id = 'edge-' + s; i.style.cssText = 'position:absolute;top:0;bottom:0;width:1px;' + s + ':0'; f.append(i); } const lift = document.querySelector('.flip'), top = lift.getBoundingClientRect().top; window.__e = []; const t0 = performance.now(), go = () => { const h = (s) => document.getElementById('edge-' + s).getBoundingClientRect().height, m = new DOMMatrix(getComputedStyle(document.querySelector('.flip-in')).transform).m11; window.__e.push([m, h('left'), h('right'), top - lift.getBoundingClientRect().top]); if (performance.now() - t0 < 1500) requestAnimationFrame(go); }; go(); })()");
    await b.click(".flip"); await sleep(270); await b.shot(join(OUT, `flip-half-${phone ? "phone" : "desk"}.webp`)); await sleep(1500);
    const e = await js("window.__e"), mid = e.filter(([m]) => m > -0.9 && m < 0.9), deep = Math.max(...mid.map(([, l, r]) => Math.max(l, r) / Math.min(l, r))), up = Math.max(...e.map((x) => x[3])); ok(`${phone ? "phone 390" : "computer 1440"}: a real turn with depth, the near edge is drawn taller than the far one`, mid.length >= 4 && deep > 1.15, `${mid.length} frames in between, near edge up to ${Math.round((deep - 1) * 100)}% taller`); ok(`${phone ? "phone 390" : "computer 1440"}: the card rises on the way and comes down again`, up > 8 && Math.abs(e.at(-1)[3]) < 1, `${up.toFixed(1)} px`);
  }
  ok("no script error in the browser", !b.errors.length, b.errors[0]);
} catch (e) { ok("the run finished", false, e.stack); } finally { await b?.close(); await Promise.all(users.map(rmUser)); }
console.log(BASE); done();

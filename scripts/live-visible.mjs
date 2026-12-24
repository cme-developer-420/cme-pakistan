// Does published content reach an ordinary student? Reads one topic of the team and changes nothing in it.
//   node scripts/live-visible.mjs ["topic title"]            BASE=https://... checks the live site
// A new 1st Year Monthly student (no address of the test scripts, so no special view) and a new Free one; both deleted again.
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { SEED_TOPICS } from "../lib/student/test-content.ts";
import { BASE, PASS, Session, done, ok, openBrowser, rmUser, svc } from "./live-lib.mjs";

const TITLE = process.argv[2] ?? "TEST Cell Membrane", OUT = join("docs", "visible-2026-12-24"), users = []; mkdirSync(OUT, { recursive: true }); let b;
const T = (r) => r.text.replaceAll("<!-- -->", "").replace(/<script[\s\S]*?<\/script>/g, ""), flat = (s) => s.replace(/\s+/g, " ").trim();
async function student(plan) {
  const { data, error } = await svc.auth.admin.createUser({ email: `cme.shot.${randomBytes(3).toString("hex")}@gmail.com`, password: PASS, email_confirm: true, user_metadata: { name: "Sample Student", whatsapp: "03001234567", college: "Sample College", university: "Sample University", year: "1st Year" } });
  if (error) throw error; const u = { id: data.user.id, email: data.user.email }; users.push(u);
  if (plan) { const r = await svc.from("subscriptions").insert({ student_id: u.id, plan, ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "live-visible" }); if (r.error) throw r.error; }
  return new Session(u).signIn();
}

try {
  const t = (await svc.from("topics").select("id,title,subjects(id,title,modules(id,title,blocks(id,title)))").eq("title", TITLE).single()).data, sub = t.subjects, mod = sub.modules, block = mod.blocks;
  const [mcqs, notes, cards] = await Promise.all([svc.from("mcqs").select("id,public_id,stem,key_point,explanation_image_r2_key,image_r2_key,mcq_options(label,text,is_correct,explanation)").eq("topic_id", t.id).eq("status", "published"), svc.from("notes").select("id,title,kind,page_count,plan_tag").eq("topic_id", t.id).eq("status", "published"), svc.from("flashcards").select("id,front,back").eq("topic_id", t.id).eq("status", "published")].map(async (x) => (await x).data));
  const seedNames = (await svc.from("topics").select("title").in("id", SEED_TOPICS)).data.map((x) => x.title); console.log(`${block.title} > ${mod.title} > ${sub.title} > ${t.title}: published ${mcqs.length} MCQs, ${notes.length} notes, ${cards.length} flashcards\n`);
  const [S, F] = [await student("monthly"), await student()]; b = await openBrowser(); await b.as(S);
  const see = async (path, name, want, shot) => { await b.open(path); await b.sleep(1200); const x = flat(await b.text()), miss = want.filter((w) => !(w instanceof RegExp ? w.test(x) : x.toLowerCase().includes(flat(w).toLowerCase()))); ok(name, !miss.length && !seedNames.some((s) => x.includes(s)), miss.length ? `missing ${miss.join(" | ")} in: ${x.slice(0, 260)}` : path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "…")); if (shot) await b.shot(join(OUT, `${shot}.webp`), true); return x; };
  const n = (k, w) => new RegExp(`\\b${k} ${w}`, "i"), place = `module=${mod.id}&subject=${sub.id}`;

  // ---- every place a student looks ----
  await see(`/browse/${block.id}?${place}`, "Curriculum: the topic with its counts", [t.title, n(mcqs.length, "MCQs"), n(notes.length, "notes")], "curriculum");
  await see(`/topic/${t.id}`, "Topic page: MCQs and every note by name", [t.title, String(mcqs.length), ...notes.map((x) => x.title)], "topic");
  await see(`/qbank?block=${block.id}&${place}`, `MCQ Bank: the topic with ${mcqs.length} MCQs`, [t.title, n(mcqs.length, "MCQs")], "mcq-bank");
  await see(`/notes?block=${block.id}&${place}&kind=master`, "Notes: Master Notes listed", notes.filter((x) => x.kind === "master").map((x) => x.title), "notes-master"); await see(`/notes?block=${block.id}&${place}&kind=revision`, "Notes: Revision Notes listed", notes.filter((x) => x.kind === "revision").map((x) => x.title), "notes-revision");
  await see(`/flashcards?block=${block.id}&${place}`, `Flashcards: the topic with ${cards.length} cards`, [t.title, n(cards.length, "(new|cards)")], "flashcards");
  await see(`/search?q=${encodeURIComponent(t.title.replace(/^TEST /, ""))}`, "Search: finds the topic and the notes", [t.title, ...notes.map((x) => x.title)], "search");
  for (const x of notes) {
    const r = await S.get(`/read/note/${x.id}`), url = r.text.replaceAll("&amp;", "&").replaceAll("\\u0026", "&").match(/https:\/\/[^"'\\ ]+\.pdf\?[^"'\\ ]+/)?.[0], f = url && await fetch(url, { headers: { range: "bytes=0-4" } }); ok(`${x.title}: the PDF opens`, r.status === 200 && f?.ok && (await f.text()) === "%PDF-", f?.status ?? r.status);
    await b.open(`/read/note/${x.id}`); ok(`${x.title}: the first page is drawn`, await b.until("[...document.querySelectorAll('main canvas')].some((c) => c.width > 100)", 40000)); await b.sleep(1500); await b.shot(join(OUT, `read-${x.kind}.webp`));
  }

  // ---- Tutor Mode: all questions, reveal only after the answer ----
  await b.open(`/qbank/start?topic=${t.id}&mode=tutor`); await b.until("document.querySelector('.opts .opt')"); const at = await b.js("location.pathname + location.search"), before = (await S.get(at)).text, texts = mcqs.flatMap((m) => [m.key_point, m.explanation_image_r2_key, ...m.mcq_options.map((o) => o.explanation)]).filter((x) => x && x.length > 12);
  const leak = texts.filter((x) => before.includes(x) || before.includes(JSON.stringify(x).slice(1, -1))); ok("Tutor Mode: before an answer the page holds no explanation, key point or key", mcqs.some((m) => before.includes(m.stem)) && !leak.length && !/is_correct|correctId":"/.test(before), leak[0]);
  const count = await b.js("document.querySelectorAll('.palette-grid button').length"); ok(`Tutor Mode: the session has all ${mcqs.length} questions`, count === mcqs.length, count);
  const bad = [], met = new Set(); let wrongs = 0;
  for (let i = 0; i < count; i++) {
    await b.js(`document.querySelectorAll('.palette-grid button')[${i}].click()`); await b.sleep(350); const id = await b.js("document.querySelector('.mcq-id').innerText"), m = mcqs.find((x) => x.public_id === id); met.add(id); if (!m) { bad.push(`${id} unknown`); continue; }
    if (await b.js("!!document.querySelector('.opt-box.correct, .key-point')")) bad.push(`${id} open before the answer`); if (m.image_r2_key && !(await b.until("(() => { const p = document.querySelector('.q-img'); return p && p.complete && p.naturalWidth > 0; })()", 15000))) bad.push(`${id} picture`);
    const right = m.mcq_options.find((o) => o.is_correct), pick = i % 2 ? right : m.mcq_options.find((o) => !o.is_correct); wrongs += pick !== right;
    await b.js(`[...document.querySelectorAll('.opts .opt')].find((x) => x.querySelector('b').innerText === '${pick.label}.').click()`); if (!(await b.until("document.querySelector('.opt-box.correct')"))) { bad.push(`${id} no reveal`); continue; } await b.sleep(1100);
    const x = await b.js("[...document.querySelectorAll('.opt-box')].map((x) => ({ l: x.querySelector('b').innerText[0], c: x.className, h: x.querySelector('.why').offsetHeight, t: x.innerText }))"), of = (l) => x.find((o) => o.l === l);
    if (!of(right.label).c.includes("correct") || (pick !== right) !== of(pick.label).c.includes("wrong")) bad.push(`${id} colours`); for (const o of m.mcq_options) if (of(o.label).h < 15 || !flat(of(o.label).t).includes(flat(o.explanation))) bad.push(`${id} ${o.label} explanation`);
    if (m.key_point && !(await b.js("document.querySelector('.key-point')?.innerText ?? ''")).includes(m.key_point)) bad.push(`${id} key point`); if (m.explanation_image_r2_key && !(await b.until("(() => { const p = document.querySelector('.why-pic'); return p && p.complete && p.naturalWidth > 0; })()", 15000))) bad.push(`${id} diagram`);
    if (i < 2) await b.shot(join(OUT, `tutor-${pick === right ? "right" : "wrong"}.webp`), true);
  }
  ok(`Tutor reveal on all ${count}: right option green, wrong pick red, every explanation and key point`, !bad.length && met.size === mcqs.length, bad.join("; ") || `${wrongs} answered wrong, ${count - wrongs} right; pictures checked: ${mcqs.filter((m) => m.image_r2_key || m.explanation_image_r2_key).length}`);
  ok("the answers are saved for the student", (await svc.from("attempts").select("id", { count: "exact", head: true }).eq("student_id", users[0].id)).count === count);

  // ---- Flashcards ----
  await b.open(`/flashcards/study?topic=${t.id}`); const turned = new Set();
  for (let i = 0; i < cards.length; i++) { await b.until("document.querySelector('.study-card[aria-busy=false]')"); const front = flat(await b.js("document.querySelector('.study-card').innerText")), c = cards.find((x) => front.includes(flat(x.front))); await b.press("Show answer"); if (c && await b.until(`document.querySelector('.study-card').innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(flat(c.back))})`, 8000)) turned.add(c.id); if (!i) await b.shot(join(OUT, "card.webp")); await b.until("!document.querySelector('.rate').disabled && getComputedStyle(document.querySelector('.rates')).visibility === 'visible'"); await b.press("Good"); await b.until(`document.querySelector('.study-end') || !document.querySelector('.study-card').innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(flat(c?.front ?? "-"))})`); }
  ok(`Flashcards: all ${cards.length} turn and show their answer`, turned.size === cards.length, turned.size);

  // ---- what stays closed ----
  const r = await F.get(`/topic/${t.id}`), free = await Promise.all(notes.map((x) => F.get(`/read/note/${x.id}`))); ok("a Free student sees the topic; notes of the Free preview open, all others stay locked", r.status === 200 && T(r).includes(t.title) && free.every((x, i) => notes[i].plan_tag === "free_preview" ? /\.pdf\?/.test(x.text) : !/\.pdf\?/.test(x.text) && /paid plans/i.test(T(x))), notes.map((x) => x.plan_tag).join(" "));
  const own = await Promise.all(SEED_TOPICS.map((id) => S.get(`/topic/${id}`))); ok("rows of the automated checks stay hidden from this student", own.every((x) => !seedNames.some((s) => T(x).includes(s))), own.map((x) => x.status).join(" "));
  ok("no script error in the browser", !b.errors.length, b.errors[0]);
} catch (e) { ok("the run reached its end", false, e.stack?.slice(0, 600)); } finally { await b?.close(); for (const u of users) await rmUser(u); }
console.log(BASE); done();

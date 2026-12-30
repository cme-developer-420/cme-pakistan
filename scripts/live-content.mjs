// Live proof of the content system (24 Dec 2026): Word import, the question form, pictures, author/reviewer, the answer reveal.
//   node scripts/live-content.mjs preview | import | form | big | mock      BASE=https://... checks the live site
// "preview" saves nothing and needs no migration; the others need 0023. "big" sends about 11 MB and takes some minutes on a slow line.
// TEST content and TEST accounts only, all removed again with their files. Pictures go to docs/content-2026-12-24.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { S3Client, DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { env } from "./live-env.mjs";
import { ANON, BASE, PASS, Session, URL_, done, markTest, mkUser, ok, openBrowser, rmUser, svc, testId } from "./live-lib.mjs";
import { makeDocx, question } from "./make-docx.mjs";

const part = process.argv[2] ?? "preview", OUT = join("docs", "content-2026-12-24"), HOST = BASE.includes("localhost") ? "local" : "live"; mkdirSync(OUT, { recursive: true });
const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT ?? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const there = (Key) => s3.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key })).then(() => true, () => false), erase = (Key) => s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key }));
const picture = (label, w = 640, h = 320) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#e8f1ff"/><path d="M${w / 2} 60 ${w / 4} ${h - 50}h${w / 2}z" fill="#fff" stroke="#0b57d9" stroke-width="5"/><text x="20" y="40" font-family="Arial" font-size="26" fill="#0b2a5b">${label}</text></svg>`)).png().toBuffer();
const dir = mkdtempSync(join(tmpdir(), "cme-doc-")), put = (name, buf) => { const p = join(dir, name); writeFileSync(p, buf); return p; };
const T = (r) => r.text.replaceAll("<!-- -->", ""), TITLE = `TEST Topic content ${randomBytes(2).toString("hex")}`, IMPORT = "/admin/content/mcqs/import";
const users = [], files = new Set(); let b, topic;
const mk = async (tag, role) => { const u = await mkUser(`ct${tag}`, role); users.push(u); return u; };
const rows = async () => (await svc.from("mcqs").select("id,public_id,stem,status,author_id,reviewer_id,key_point,image_r2_key,explanation_image_r2_key,import_batch_id,mcq_options(id,label,text,is_correct,explanation)").eq("topic_id", topic).order("created_at")).data ?? [];
const keep = (list) => { for (const m of list) for (const k of [m.image_r2_key, m.explanation_image_r2_key]) if (k) files.add(k); return list; };

try {
  const subject = (await svc.from("subjects").select("id, modules!inner(title)").eq("title", "Physiology").eq("modules.title", "Foundation").single()).data.id;
  const [au, re, st] = await Promise.all([mk("author", "author"), part !== "preview" && mk("reviewer", "reviewer"), mk("student")]);
  const [A, S] = await Promise.all([new Session(au).signIn({ mfa: true }), new Session(st).signIn()]);
  const R = re && await new Session(re).signIn({ mfa: true }); b = await openBrowser(); await b.as(A);
  if (part === "form") { // the author makes the topic in the panel
    await b.open("/admin/content"); const r = await A.submit("/admin/content", 'placeholder="Name of the new topic"', { subject_id: subject, title: TITLE }); topic = (await svc.from("topics").select("id").eq("title", TITLE).maybeSingle()).data?.id; if (topic) topic = await markTest(topic);
    ok("author creates a topic under a subject in the panel", !!topic, r.status); await b.open(`/admin/content?topic=${topic}`); ok("the topic offers notes of both kinds, the Word import and a flashcard", /Add Master Notes[\s\S]*Add Revision Notes[\s\S]*Import MCQs from Word[\s\S]*Add a flashcard/.test(await b.text())); await b.shot(join(OUT, `topic-${HOST}.webp`));
  } else topic = (await svc.from("topics").insert({ id: testId(), subject_id: subject, title: TITLE, position: 950 }).select("id").single()).data.id;
  const check = async (path) => { await b.open(`${IMPORT}?topic=${topic}`); await b.file('form[aria-label="Import from Word"] input[type="file"]', path); await b.until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim().startsWith('Check the document') && !x.disabled)"); await b.press("Check the document"); await b.until("document.querySelector('.import-found, .answer.bad')", 300000); await b.sleep(400); return b.text(); };
  const stemPic = await picture("TEST stem picture"), why = await picture("TEST diagram");
  const DOC = makeDocx([
    ...question(1, "TEST content one with a picture", { picture: stemPic, key: "TEST key point one" }),
    ...question(2, "TEST content two with a diagram", { answer: "C", diagram: why, explanation: "TEST detailed explanation of C", why: { A: "TEST why not A", B: "TEST why not B", D: "TEST why not D" }, key: "TEST key point two" }),
    ...question(3, "TEST content three without pictures", { answer: "A", why: { B: "why not B", C: "why not C", D: "why not D" }, key: "" }),
    ...question(4, "TEST content four is broken", { answer: "", options: ["one", "two", "three"], explanation: "" }),
    ...question(5, "TEST content three  without PICTURES", { answer: "A", why: { B: "x", C: "x", D: "x" } }),
  ]);

  if (part === "preview" || part === "import") {
    // ---- the template ----
    const r = await fetch(`${BASE}${IMPORT}/template`, { headers: { cookie: A.hdr() }, redirect: "manual" }), t = Buffer.from(await r.arrayBuffer());
    ok("author downloads the template as a Word file", r.status === 200 && t.subarray(0, 2).toString() === "PK" && /attachment.*\.docx/.test(r.headers.get("content-disposition") ?? ""), `${r.status} ${t.length} bytes`);
    const no = await fetch(`${BASE}${IMPORT}/template`, { headers: { cookie: S.hdr() }, redirect: "manual" }); ok("a student does not get it", no.status === 404 || (no.status >= 300 && no.status < 400), no.status);
    if (part === "preview") { const x = await check(put("template.docx", t)); ok("the template itself reads without a problem, with its diagram", /1 question found/.test(x) && /All of them are ready/.test(x) && await b.js("!!document.querySelector('.import-list .why-pic')"), x.match(/\d+ questions? found/)?.[0]); }

    // ---- the preview ----
    const x = await check(put("test-content.docx", DOC)); await b.shot(join(OUT, `import-preview-${HOST}.webp`), true);
    ok("preview: five questions found, three ready, two skipped", /5 questions found/.test(x) && /3 ready to import\. 2 with a problem/.test(x), x.match(/\d+ ready[^.]*\.[^.]*/)?.[0]);
    const errs = await b.js("[...document.querySelectorAll('.import-problems > li')].map((l) => l.innerText.replace(/\\n+/g, ' | '))"); ok("the broken question says everything that is missing", errs.length === 2 && /Q4/.test(errs[0]) && /answer is missing/i.test(errs[0]) && /option/i.test(errs[0]) && /explanation/i.test(errs[0]), errs[0]); ok("the repeated question is named as a duplicate", /Q5/.test(errs[1]) && /Duplicate/.test(errs[1]) && /Q3/.test(errs[1]), errs[1]);
    ok("each question shows its answer, its explanations, its pictures and its key point", await b.js("(() => { const l = [...document.querySelectorAll('.import-list > li')]; return l[0].querySelector('.opt-box.correct .opt').innerText.includes('two') && !!l[0].querySelector('.q-img') && !l[0].querySelector('.why-pic') && l[1].querySelector('.opt-box.correct .opt').innerText.includes('three') && !!l[1].querySelector('.opt-box.correct .why-pic') && !l[1].querySelector('.q-img') && l[1].innerText.includes('TEST why not A') && l[1].querySelector('.key-point').innerText.includes('TEST key point two') && !l[2].querySelector('.key-point'); })()"));
    ok("the preview saves nothing", !(await rows()).length); await b.size(390, 844, true); await b.sleep(300); ok("the preview fits a phone", await b.js("document.documentElement.scrollWidth <= innerWidth")); await b.size();
    const bad = await check(put("notes.docx", Buffer.from("this is not a Word file"))); ok("a file that is not a Word document is refused in words", !/question found/.test(bad) && await b.js("!!document.querySelector('.answer.bad')"), await b.js("document.querySelector('.answer.bad')?.innerText"));
  }

  if (part === "import") {
    // ---- drafts only ----
    await check(put("test-content.docx", DOC)); await b.press("Import 3 questions as drafts"); ok("the import opens the list of the new drafts", await b.until("location.search.includes('batch=') && document.querySelector('table.t tbody tr')", 60000)); await b.sleep(900); await b.shot(join(OUT, `drafts-${HOST}.webp`));
    let list = keep(await rows()); ok("three drafts under the chosen topic, nothing published, no public ID", list.length === 3 && list.every((m) => m.status === "draft" && !m.public_id && m.author_id === au.id && m.import_batch_id), list.map((m) => m.status).join());
    ok("every field is stored: answer, explanations, key point, each picture with its own question", list[0].image_r2_key && !list[0].explanation_image_r2_key && list[1].explanation_image_r2_key && !list[1].image_r2_key && !list[2].image_r2_key && list[0].key_point === "TEST key point one" && list[2].key_point === null && list.map((m) => m.mcq_options.find((o) => o.is_correct).label).join("") === "BCA" && list.every((m) => m.mcq_options.length === 4 && m.mcq_options.every((o) => o.explanation)));
    ok("the pictures are in the private store", (await Promise.all([...files].map(there))).every(Boolean), files.size);
    const again = await check(put("test-content.docx", DOC)); ok("the same document again: all known, nothing can be imported twice", /0 ready to import/.test(again) && /this topic already has this question/.test(again) && !(await b.press("Import")));
    // ---- the author sends, and cannot publish ----
    await b.open(`/admin/content/mcqs?batch=${list[0].import_batch_id}`); await b.press("Send the ticked questions for checking"); await b.until("/sent for checking/.test(document.querySelector('main').innerText)"); list = await rows(); ok("author sends the drafts for checking", list.every((m) => m.status === "waiting_for_checking"));
    const page = await R.get(`/admin/check/mcq/${list[1].id}`), form = [...page.text.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => f.includes(">Publish<")), fd = () => { const d = new FormData(); for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)) d.append(m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&")); return d; };
    const own = await A.get(`/admin/check/mcq/${list[1].id}`); for (const to of [`/admin/check/mcq/${list[1].id}`, "/admin"]) { const r = await fetch(BASE + to, { method: "POST", body: fd(), headers: { cookie: A.hdr() }, redirect: "manual" }); await r.arrayBuffer(); }
    ok("the author has no check screen, and the reviewer's Publish form sent by the author does nothing", own.status === 404 && (await rows()).every((m) => m.status === "waiting_for_checking"), own.status);
    // ---- the reviewer publishes ----
    await b.as(R); await b.open(`/admin/check/mcq/${list[1].id}`); ok("the reviewer sees the question as students will, with the diagram", await b.js("!!document.querySelector('.opt-box.correct .why-pic') && document.querySelector('.key-point').innerText.includes('TEST key point two')")); await b.shot(join(OUT, `check-${HOST}.webp`), true);
    for (const m of list) { await b.open(`/admin/check/mcq/${m.id}`); await b.press("Publish"); await b.until("!location.pathname.includes('/mcq/')"); }
    list = await rows(); ok("a second person publishes them: public IDs, reviewer recorded", list.every((m) => m.status === "published" && /^CME-\d+$/.test(m.public_id) && m.reviewer_id === re.id), list.map((m) => m.public_id).join(" "));

    // ---- the student: Tutor Mode ----
    await svc.from("subscriptions").insert({ student_id: st.id, plan: "monthly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "TEST live-content" });
    const SECRET = /why not|TEST detailed|TEST key point|why B is right|is_correct|correctId":"|explanation_image/;
    await b.as(S); await b.open(`/qbank/start?topic=${topic}&mode=tutor`); await b.until("document.querySelector('.opts .opt')"); const at = await b.js("location.pathname + location.search"); let html = T(await S.get(at));
    ok("before an answer the page holds no key, explanation, diagram or key point", /TEST content/.test(html) && !SECRET.test(html) && list.every((m) => !m.explanation_image_r2_key || !html.includes(m.explanation_image_r2_key)), html.match(SECRET)?.[0]);
    const key = () => list.find((m) => m.public_id === shown), pickAt = (right) => key().mcq_options.find((o) => o.is_correct === right); let shown = "";
    const go = async (n) => { await b.js(`document.querySelectorAll('.palette-grid button')[${n}].click()`); await b.sleep(250); shown = await b.js("document.querySelector('.mcq-id').innerText"); };
    const pick = (o) => b.js(`[...document.querySelectorAll('.opts .opt')].find((x) => x.querySelector('b').innerText === '${o.label}.').click()`), boxes = () => b.js("[...document.querySelectorAll('.opt-box')].map((x) => ({ l: x.querySelector('b').innerText[0], c: x.className, open: x.querySelector('.why').offsetHeight, text: x.innerText, pic: !!x.querySelector('.why-pic') }))");
    const order = []; for (const n of [0, 1, 2]) { await go(n); order.push(shown); } const n2 = order.indexOf(list[1].public_id), n1 = order.indexOf(list[0].public_id), n3 = order.indexOf(list[2].public_id);
    await go(n2); await b.js("window.__a = []; document.addEventListener('animationstart', (e) => __a.push(e.animationName), true); document.addEventListener('transitionrun', (e) => { if (e.target.classList.contains('why') && e.propertyName === 'grid-template-rows') __a.push('open'); }, true); 1");
    const wrong = pickAt(false); await b.js("(() => { window.__h = []; let t0 = 0; const f = () => { const w = document.querySelector('.opt-box.correct .why'); if (w) { t0 ||= performance.now(); __h.push(w.offsetHeight); } if (!t0 || performance.now() - t0 < 1400) requestAnimationFrame(f); }; f(); })()"); await pick(wrong); await b.until("document.querySelector('.opt-box.correct')"); await b.sleep(1800); await b.shot(join(OUT, `reveal-wrong-${HOST}.webp`), true);
    let x = await boxes(); const right = pickAt(true).label; ok("wrong pick: it turns red and the right one green", x.find((o) => o.l === wrong.label).c.includes("wrong") && x.find((o) => o.l === right).c.includes("correct") && x.filter((o) => /correct|wrong/.test(o.c)).length === 2, x.map((o) => o.c).join(" | "));
    ok("every option is open with its explanation; the diagram sits under the right one only", x.every((o) => o.open > 20 && /TEST (why not|detailed)/.test(o.text)) && x.filter((o) => o.pic).length === 1 && x.find((o) => o.l === right).pic, x.map((o) => o.open).join());
    const h = await b.js("window.__h"), steps = new Set(h).size, anims = await b.js("window.__a"); ok("the explanation grows smoothly and nothing shakes", anims.filter((a) => a === "open").length === 4 && !anims.some((a) => /shake|wobble|jolt/i.test(a)) && steps > 8 && Math.max(...h.map((v, i) => v - (h[i - 1] ?? v))) < h.at(-1) / 2, `${steps} heights on the way (${h.filter((v, i) => v !== h[i - 1]).join(" ")}), ${[...new Set(anims)].join(" ")}`);
    ok("the key point stands below in its own card, the diagram has arrived", await b.js("(() => { const k = document.querySelector('.key-point'), l = [...document.querySelectorAll('.opt-box')].at(-1), i = document.querySelector('.why-pic'); return k.innerText.includes('TEST key point two') && k.getBoundingClientRect().top > l.getBoundingClientRect().bottom && i.complete && i.naturalWidth > 0; })()"));
    await b.js("document.querySelector('.opt-box.correct .opt').click()"); await b.sleep(600); const shut = (await boxes()).find((o) => o.l === right).open; await b.js("document.querySelector('.opt-box.correct .opt').click()"); await b.sleep(700); ok("an explanation closes and opens again", shut === 0 && (await boxes()).find((o) => o.l === right).open > 20, shut);
    await go(n1); ok("the next question starts closed, with its own picture", await b.js("!document.querySelector('.opt-box.correct, .key-point') && !!document.querySelector('.q-img')")); await pick(pickAt(true)); await b.until("document.querySelector('.opt-box.correct')"); await b.sleep(1500); x = await boxes(); ok("right pick: green, no red anywhere", x.filter((o) => o.c.includes("correct")).length === 1 && !x.some((o) => o.c.includes("wrong")) && /Your answer, correct/.test(x.find((o) => o.c.includes("correct")).text)); await b.shot(join(OUT, `reveal-right-${HOST}.webp`), true);
    await b.size(390, 844, true); await b.sleep(400); ok("the reveal fits a phone", await b.js("document.documentElement.scrollWidth <= innerWidth")); await b.shot(join(OUT, `reveal-phone-${HOST}.webp`), true); await b.size();
    await b.motion("reduce"); await go(n3); await b.js("window.__a = []"); await pick(pickAt(true)); await b.until("document.querySelector('.opt-box.correct')"); await b.sleep(120); x = await boxes();
    ok("reduced motion: all is there at once, without movement; no key point, so none is shown", x.every((o) => o.open > 20) && !(await b.js("document.querySelector('.key-point')")) && !(await b.js("window.__a.some((a) => /land|pop/.test(a))")), x.map((o) => o.open).join()); await b.motion("no-preference");

    // ---- Practice: the same reveal, only at the end ----
    await b.open(`/qbank/start?topic=${topic}&mode=practice`); await b.until("document.querySelector('.opts .opt')"); const pr = await b.js("location.pathname + location.search");
    for (const n of [0, 1, 2]) { await go(n); await pick(pickAt(n !== 0)); await b.until("!document.querySelector('.submit[aria-busy]')"); await b.sleep(500); } html = T(await S.get(pr)); ok("Practice: with all answers given, still no key or explanation in the page", !SECRET.test(html) && !(await b.js("document.querySelector('.opt-box.correct, .why-in')")), html.match(SECRET)?.[0]);
    await b.js("[...document.querySelectorAll('.finish')].find((x) => x.offsetParent).click()"); ok("Practice review: the same options, explanations, diagram and key points", await b.until("document.querySelectorAll('.review-q').length === 3", 40000) && await b.js("document.querySelectorAll('.review-q .opt-box.correct').length === 3 && document.querySelectorAll('.review-q .opt-box.wrong').length === 1 && document.querySelectorAll('.review-q .why-pic').length === 1 && document.querySelectorAll('.review-q .key-point').length === 2 && document.querySelectorAll('.review-q .q-img').length === 1")); for (const s of [".why-pic", ".q-img"]) { await b.js(`document.querySelector('.review-q ${s}').scrollIntoView({ block: 'center' })`); ok(`Practice review: the picture ${s} loads`, await b.until(`(() => { const i = document.querySelector('.review-q ${s}'); return i.complete && i.naturalWidth > 0; })()`)); } await b.js("scrollTo(0, 0)"); await b.sleep(1200); await b.shot(join(OUT, `review-${HOST}.webp`), true);
    const sb = createClient(URL_, ANON, { auth: { persistSession: false } }); await sb.auth.signInWithPassword({ email: st.email, password: PASS }); ok("straight to the database a student reads no key point, diagram name or explanation", (await Promise.all([sb.from("mcqs").select("key_point").limit(1), sb.from("mcqs").select("explanation_image_r2_key").limit(1), sb.from("mcq_options").select("explanation,is_correct").limit(1)])).every((r) => r.error));
  }

  if (part === "form") {
    // ---- one question by hand, with everything ----
    const F = "/admin/content/mcqs", p1 = put("stem.png", stemPic), p2 = put("why.png", why); await b.as(A); await b.open(`${F}/new`);
    const label = await b.js(`[...document.querySelectorAll('#topic-list option')].map((o) => o.value).find((v) => v.endsWith(${JSON.stringify(TITLE)}))`); await b.fill('[name="topic"]', label); await b.fill('[name="stem"]', "TEST content by hand"); await b.fill('[name="key_point"]', "TEST key point by hand");
    for (const l of ["A", "B", "C", "D"]) { await b.fill(`[name="text_${l}"]`, `TEST option ${l}`); await b.fill(`[name="exp_${l}"]`, `TEST why ${l}`); } await b.js("document.querySelector('[name=correct][value=D]').click()"); await b.file('input[name="image"]', p1); await b.file('input[name="explanation_image"]', p2);
    await b.shot(join(OUT, `form-${HOST}.webp`), true); await b.until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim() === 'Send for checking' && !x.disabled)"); await b.press("Send for checking"); await b.until("location.search.includes('saved=1')", 60000);
    let [m] = keep(await rows()); ok("the single form saves both pictures, all explanations and the key point", m?.status === "waiting_for_checking" && m.image_r2_key && m.explanation_image_r2_key && m.key_point === "TEST key point by hand" && m.mcq_options.find((o) => o.is_correct).label === "D" && m.mcq_options.every((o) => o.explanation), m?.status);
    await b.as(R); await b.open(`/admin/check/mcq/${m.id}`); await b.press("Publish"); await b.until("!location.pathname.includes('/mcq/')"); [m] = await rows(); ok("the reviewer publishes it", m.status === "published", m.public_id);
    // ---- a correction of a published question ----
    await b.as(A); await b.open(`${F}/${m.id}`); await b.fill('[name="key_point"]', "TEST key point corrected"); await b.js("document.querySelector('[name=remove_explanation_image]').click()"); await b.press("Send this change for checking"); await b.until("location.search.includes('edit=1')", 60000); const ed = (await svc.from("content_edits").select("id,status").eq("target_id", m.id).single()).data; ok("students keep the old version while a change waits", (await rows())[0].key_point === "TEST key point by hand" && ed.status === "waiting_for_checking");
    await b.as(R); await b.open(`/admin/check/edit/${ed.id}`); ok("the reviewer sees the changed version", await b.js("document.querySelector('.key-point').innerText.includes('corrected') && !document.querySelector('.why-pic') && !!document.querySelector('.q-img')")); await b.press("Publish"); await b.until("!location.pathname.includes('/edit/')"); const [now] = await rows();
    ok("after publishing: new key point, the diagram and its file are gone, the ID stays", now.key_point === "TEST key point corrected" && !now.explanation_image_r2_key && now.image_r2_key === m.image_r2_key && now.public_id === m.public_id && !(await there(m.explanation_image_r2_key)));
    // ---- a card straight under a topic ----
    await b.as(A); await b.open(`/admin/content/flashcards/new?topic=${topic}`); ok("the card form has the topic filled in and no AI anywhere", await b.js(`document.querySelector('[name=topic]').value === ${JSON.stringify(topic)}`) && !/\bAI\b|draft with/i.test(await b.text())); await b.fill('[name="front"]', "TEST card front"); await b.fill('[name="back"]', "TEST card back"); await b.file('input[name="image"]', p2); await b.shot(join(OUT, `card-form-${HOST}.webp`), true);
    await b.until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim() === 'Send for checking' && !x.disabled)"); await b.press("Send for checking"); await b.until("location.search.includes('saved=1')", 60000); const card = async () => (await svc.from("flashcards").select("id,status,topic_id,image_r2_key,note_id,mcq_id,author_id").eq("topic_id", topic).maybeSingle()).data; let c = await card(); if (c?.image_r2_key) files.add(c.image_r2_key);
    ok("a card with front, back and picture needs only its topic", c?.status === "waiting_for_checking" && c.image_r2_key && !c.note_id && !c.mcq_id, c?.status); ok("the author has no check screen for it", (await A.get(`/admin/check/card/${c.id}`)).status === 404);
    await b.as(R); await b.open(`/admin/check/card/${c.id}`); await b.press("Publish"); await b.until("!location.pathname.includes('/card/')"); c = await card(); ok("the reviewer publishes it, no setting stands in the way", c.status === "published");
  }

  if (part === "mock") {
    // ---- a mock exam: nothing before the end, the same reveal after it ----
    await svc.from("subscriptions").insert({ student_id: st.id, plan: "monthly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "TEST live-content" }); await b.as(S); await b.open("/mocks");
    await b.js("[...document.querySelectorAll('main form')].find((f) => f.closest('.mock-card, article, li, section')?.innerText.includes('TEST Mock')).querySelector('button').click()"); ok("the mock starts", await b.until("document.querySelector('.opts .opt')", 40000)); const at = await b.js("location.pathname + location.search"), n = await b.js("document.querySelectorAll('.palette-grid button').length");
    for (let i = 0; i < n; i++) { await b.js(`document.querySelectorAll('.palette-grid button')[${i}].click()`); await b.sleep(200); await b.js("document.querySelector('.opts .opt').click()"); await b.until("/All answers saved/.test(document.body.innerText)"); }
    ok("during the exam: no key or explanation in the page, nothing opens", !/keyed answer|TEST: |is_correct|correctId":"/.test(T(await S.get(at))) && !(await b.js("document.querySelector('.opt-box.correct, .opt-box.wrong, .why-in')")));
    await b.js("[...document.querySelectorAll('.finish')].find((x) => x.offsetParent).click()"); ok("after it: every question shows the right option in green and every explanation", await b.until(`document.querySelectorAll('.review-q').length === ${n}`, 40000) && await b.js(`document.querySelectorAll('.review-q .opt-box.correct').length === ${n} && document.querySelectorAll('.review-q .why-in').length === ${n * 4}`), `${n} questions`);
    await b.js("document.querySelector('.review-q .opt').click()"); await b.sleep(600); ok("and each one can be closed", (await b.js("document.querySelector('.review-q .why').offsetHeight")) === 0); await b.shot(join(OUT, `mock-review-${HOST}.webp`));
  }

  if (part === "big") {
    // ---- files over the host's 4.5 MB limit ----
    const noise = await sharp(randomBytes(1300 * 1000 * 3), { raw: { width: 1300, height: 1000, channels: 3 } }).png().toBuffer(), doc = makeDocx([...question(1, "TEST content big one", { picture: noise }), ...question(2, "TEST content big two", { diagram: noise })].map((l) => l)); console.log(`      Word document ${(doc.length / 1048576).toFixed(1)} MB`);
    const x = await check(put("big.docx", doc)); ok("a Word document over 4.5 MB arrives and is read", /2 questions found/.test(x) && /ready to import/.test(x), x.match(/\d+ questions? found/)?.[0] ?? await b.js("document.querySelector('.answer.bad')?.innerText"));
    const left = (await s3.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, Prefix: `uploads/${au.id}/` }))).Contents ?? []; for (const o of left) files.add(o.Key); ok("its parts wait under the author's own folder", left.length > 1 && left.every((o) => o.Size <= 2097152), left.length);
    const { PDFDocument, StandardFonts } = await import("pdf-lib"), pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica), img = await pdf.embedPng(noise);
    for (let i = 0; i < 2; i++) { const p = pdf.addPage([595, 842]); p.drawText("TEST placeholder text of a big PDF. It only exists to test the CME website.", { x: 40, y: 780, size: 11, font }); p.drawImage(i ? await pdf.embedPng(await sharp(randomBytes(900 * 900 * 3), { raw: { width: 900, height: 900, channels: 3 } }).png().toBuffer()) : img, { x: 40, y: 300, width: 400, height: 400 }); }
    const bytes = Buffer.from(await pdf.save()); console.log(`      PDF ${(bytes.length / 1048576).toFixed(1)} MB`);
    await b.open(`/admin/content/notes/new?topic=${topic}&kind=master`); await b.fill('[name="title"]', "TEST Master Notes big"); await b.file('input[name="file"]', put("big.pdf", bytes)); await b.until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim().startsWith('Send for checking') && !x.disabled)"); await b.press("Send for checking"); await b.until("location.pathname.match(/notes\\/[0-9a-f-]{36}/) || document.querySelector('.answer.bad')", 400000);
    const big = async () => (await svc.from("notes").select("id,status,kind,topic_id,r2_key,page_count,text_status").eq("topic_id", topic).maybeSingle()).data; for (let i = 0; i < 400 && ((await big())?.text_status ?? "preparing") === "preparing"; i++) await b.sleep(1000); const n = await big(); if (n?.r2_key) files.add(n.r2_key); ok("Master Notes over 4.5 MB are saved to exactly this topic and wait for checking", n?.status === "waiting_for_checking" && n.kind === "master" && n.page_count === 2 && await there(n.r2_key), JSON.stringify(n) ?? await b.js("document.querySelector('.answer.bad')?.innerText"));
    for (const o of (await s3.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, Prefix: `uploads/${au.id}/` }))).Contents ?? []) files.add(o.Key);
  }
  ok("no script error in the browser", !b.errors.length, b.errors[0]);
} catch (e) { ok("the run reached its end", false, e.stack?.slice(0, 700)); if (b) await b.shot(join(tmpdir(), "live-content-stop.webp")).catch(() => {}); } finally {
  await b?.close(); rmSync(dir, { recursive: true, force: true });
  topic ??= (await svc.from("topics").select("id").eq("title", TITLE).maybeSingle()).data?.id; // made, but the answer got lost on the way
  if (topic) {
    const list = keep(await (async () => (await svc.from("mcqs").select(part === "preview" ? "id" : "id,import_batch_id,image_r2_key,explanation_image_r2_key").eq("topic_id", topic)).data ?? [])()), ids = list.map((m) => m.id);
    for (const c of (await svc.from("flashcards").select("id,image_r2_key").eq("topic_id", topic)).data ?? []) { if (c.image_r2_key) files.add(c.image_r2_key); await svc.from("flashcards").delete().eq("id", c.id); }
    if (users[0]) for (const u of users) { await svc.from("attempts").delete().eq("student_id", u.id); await svc.from("quiz_sessions").delete().eq("student_id", u.id); await svc.from("mock_sessions").delete().eq("student_id", u.id); }
    if (ids.length) { await svc.from("content_edits").delete().in("target_id", ids); await svc.from("mcqs").delete().in("id", ids); }
    await svc.from("notes").delete().eq("topic_id", topic); await svc.from("topic_progress").delete().eq("topic_id", topic); const r = await svc.from("topics").delete().eq("id", topic); if (r.error) console.log("topic kept:", r.error.message);
    const batches = [...new Set(list.map((m) => m.import_batch_id).filter(Boolean))]; if (batches.length) await svc.from("import_batches").delete().in("id", batches);
    for (const f of files) await erase(f); const stay = (await Promise.all([...files].map(there))).filter(Boolean).length;
    const gone = !(await svc.from("topics").select("id").eq("id", topic)).data.length && !(ids.length && (await svc.from("mcqs").select("id").in("id", ids)).data.length);
    ok(`cleaned up: ${ids.length} questions, ${files.size} files, the topic`, gone && !stay, stay);
  }
  await Promise.all(users.map(rmUser));
}
done();

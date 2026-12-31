// Import goes straight to Check & Publish, "Publish all", one waiting change per item, no length limits, and the AI Tutor
// button in Tutor Mode. TEST accounts and TEST rows in a TEST topic only, all removed again with their files.
//   node --experimental-strip-types scripts/live-publish.mjs          (local server on port 3000; BASE=https://... checks the live site)
// The real team's waiting items are on the same list: before every press of "Publish all" everything that is not of this
// run is taken out of the form, and the run stops if that does not hold.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { env } from "./live-env.mjs";
import { BASE, Session, done, mkUser, ok, openBrowser, rmUser, svc, testId } from "./live-lib.mjs";
import { makeDocx, question } from "./make-docx.mjs";

const HOST = BASE.includes("localhost") ? "" : "live-"; // screenshots of a live run keep their own names
const OUT = join("docs", "publish-2026-12-30"); mkdirSync(OUT, { recursive: true });
const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const users = [], files = new Set(), W = "waiting_for_checking"; let b, topic;
/** A long text that ends in a mark, so a cut would show. */
const long = (tag, n) => `TEST ${tag} ${"word ".repeat(Math.ceil(n / 5))}END-${tag}`;
const rows = async (table, sel = "id,status,author_id") => must(await svc.from(table).select(sel).eq("topic_id", topic).order("created_at"));
const ours = async () => (await Promise.all(["mcqs", "notes", "flashcards"].map((t) => rows(t)))).flat();
const changes = async (id) => must(await svc.from("content_edits").select("id,status,payload").eq("target_id", id).eq("status", W));
const theirs = async () => {
  const mine = new Set((await ours()).map((x) => x.id)), out = [];
  for (const t of ["mcqs", "notes", "flashcards", "mock_exams", "content_edits"]) out.push(...must(await svc.from(t).select(t === "content_edits" ? "id,target_id" : "id").eq("status", W)).filter((x) => !mine.has(x.id) && !mine.has(x.target_id)).map((x) => `${t}:${x.id}`));
  return out.sort().join();
};
/** Presses "Publish all" for the items in `ids` only. Taking the others out and pressing is one step on the page. */
async function publishAll(ids, extra = []) {
  await b.open("/admin/check");
  const r = await b.js(`(() => { const mine = new Set(${JSON.stringify(ids)}), f = document.querySelector('input[name=item]')?.form; if (!f) return { listed: 0 };
    for (const i of f.querySelectorAll('input[name=item]')) if (!mine.has(i.value.split(':')[1])) i.remove();
    for (const v of ${JSON.stringify(extra)}) { const i = document.createElement('input'); i.type = 'hidden'; i.name = 'item'; i.value = v; f.append(i); mine.add(v.split(':')[1]); }
    const left = [...f.querySelectorAll('input[name=item]')]; if (!left.length || !left.every((i) => mine.has(i.value.split(':')[1]))) return { listed: -1 };
    window.__old = 1; f.querySelector('button').click(); return { listed: left.length }; })()`);
  if (r.listed <= 0) throw new Error(`Publish all not pressed (${r.listed})`);
  await b.until("/[?&](all|error)=/.test(location.search) && !document.querySelector('form button[disabled]')", 120000); await b.sleep(800);
  return { ...r, url: await b.js("decodeURIComponent(location.search)"), text: await b.text() };
}

try {
  const [boss, author, reviewer, student] = await Promise.all([["pub-boss", "superadmin"], ["pub-author", "author"], ["pub-reviewer", "reviewer"], ["pub-student", "student"]].map(([t, r]) => mkUser(t, r))); users.push(boss, author, reviewer, student);
  const [B, A, V] = await Promise.all([boss, author, reviewer].map((u) => new Session(u).signIn({ mfa: true }))), S = await new Session(student).signIn();
  must(await svc.from("subscriptions").insert({ student_id: student.id, plan: "monthly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "TEST live-publish" }));
  const subject = must(await svc.from("subjects").select("id, modules!inner(title)").eq("title", "Physiology").eq("modules.title", "Foundation").single()).id;
  const t = must(await svc.from("topics").insert({ id: testId(), subject_id: subject, title: "TEST topic publish", position: 993 }).select("id, subjects(title, modules(title, blocks(title)))").single());
  topic = t.id; const path = `${t.subjects.modules.blocks.title} › ${t.subjects.modules.title} › ${t.subjects.title} › TEST topic publish`;
  // Over 500 in a key point (and over 1000 / 2000 on a card) needs migration 0026.
  const probe = await svc.from("mcqs").insert({ topic_id: "00000000-0000-0000-0000-000000000000", stem: "TEST probe", key_point: "x".repeat(600) });
  const open26 = !/key_point_length/.test(probe.error?.message ?? ""); console.log(`      migration 0026 ${open26 ? "is in place" : "NOT RUN: long key point and long card are not checked"}`);
  const KEY = open26 ? long("key", 3000) : "TEST key point", STEM = long("stem", 6000), OPT = long("option", 1500), EXP = long("explanation", 9000), WHY = long("why", 6000);
  const before = await theirs(); console.log(`      waiting items of the team, not to be touched: ${before ? before.split(",").length : 0}`);
  b = await openBrowser(); await b.as(A);

  // ---- the author imports ten from Word, looks at the preview, presses once ----
  const dir = mkdtempSync(join(tmpdir(), "cme-pub-")), file = join(dir, "ten.docx");
  writeFileSync(file, makeDocx(Array.from({ length: 10 }, (_, i) => question(i + 1, i ? `TEST publish question ${i + 1}` : STEM, i ? {} : { key: KEY, explanation: EXP, options: [OPT, "two", "three", "four"], why: { A: WHY, C: "why not C", D: "why not D" } })).flat()));
  await b.open(`/admin/content/mcqs/import?topic=${topic}`); await b.file('form[aria-label="Import from Word"] input[type="file"]', file);
  await b.until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim().startsWith('Check the document') && !x.disabled)"); await b.press("Check the document");
  await b.until("document.querySelector('.import-found')", 120000); await b.sleep(500);
  ok("the preview finds ten, all ready, and saves nothing", /10 questions found/.test(await b.text()) && !(await rows("mcqs")).length);
  ok("one press: the button says Send for checking, no drafts button", await b.press("Send for checking") && true); await b.until("location.search.includes('batch=') && document.querySelector('table.t tbody tr')", 120000); await b.sleep(900);
  let qs = await rows("mcqs", "id,status,stem,key_point,author_id,import_batch_id,public_id");
  ok("all ten wait for checking as one batch; no draft anywhere", qs.length === 10 && qs.every((q) => q.status === W && q.author_id === author.id) && new Set(qs.map((q) => q.import_batch_id)).size === 1, qs.map((q) => q.status).join());
  ok("the list says so", /10 sent to Check & Publish as one batch/.test(await b.text()));
  const q1 = qs.find((q) => q.stem === STEM);
  ok("stored whole: stem, key point", !!q1 && q1.key_point === KEY, `${q1?.stem.length} / ${q1?.key_point.length} characters`);
  const opts = must(await svc.from("mcq_options").select("label,text,explanation").eq("mcq_id", q1.id).order("position"));
  ok("stored whole: option, explanation, why-others-wrong", opts[0].text === OPT && opts[1].explanation === EXP && opts[0].explanation === WHY, opts.map((o) => `${o.text.length}/${o.explanation.length}`).join(" "));

  // ---- notes and a flashcard go straight there too; a draft only on purpose ----
  const pdfDoc = await PDFDocument.create(), font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) pdfDoc.addPage([595, 842]).drawText(`TEST publish notes page ${i}. Placeholder for an automated proof only.`, { x: 40, y: 780, size: 11, font });
  const pdf = new File([await pdfDoc.save()], "test.pdf", { type: "application/pdf" });
  const card = { topic, kind: "qa", front: open26 ? long("front", 1500) : "TEST card front", back: open26 ? long("back", 3500) : "TEST card back", source: "", mcq: "", intent: "submit" };
  const firstSubmit = () => b.js("document.querySelector('main form button[type=submit], main form button:not([type])')?.innerText.trim()");
  const defaults = []; for (const p of ["mcqs/new", "notes/new", "flashcards/new"]) { await b.open(`/admin/content/${p}?topic=${topic}`); defaults.push(await firstSubmit()); }
  ok("question, notes and flashcard forms: the main button (also Enter) sends for checking", defaults.every((x) => /^Send for checking/.test(x ?? "")), defaults.join(" | "));
  await A.submit("/admin/content/notes/new", 'name="kind"', { kind: "master", topic, title: "TEST publish notes", file: pdf, intent: "submit" });
  await A.submit("/admin/content/flashcards/new", "Send for checking", card);
  const note = (await rows("notes", "id,status,r2_key"))[0], cd = (await rows("flashcards", "id,status,front,back"))[0];
  ok("added notes and flashcard wait for checking at once", note?.status === W && cd?.status === W, `${note?.status} ${cd?.status}`);
  if (open26) ok("a long flashcard is stored whole", cd.front === card.front && cd.back === card.back, `${cd.front.length}/${cd.back.length}`);
  const one = { topic: path, stem: "TEST publish draft on purpose", correct: "A", intent: "draft", difficulty: "", source_tag: "" }; for (const l of "ABCD") { one[`text_${l}`] = `TEST ${l}`; one[`exp_${l}`] = `TEST why ${l}`; }
  await A.submit("/admin/content/mcqs/new", 'name="stem"', one);
  const draft = (await rows("mcqs", "id,status,stem")).find((q) => q.stem === one.stem); ok("Save as draft on a single item still makes a draft", draft?.status === "draft", draft?.status);
  must(await svc.from("mcq_options").delete().eq("mcq_id", draft.id)); must(await svc.from("mcqs").delete().eq("id", draft.id));

  // ---- the superadmin: Publish all after opening three ----
  const all = [...qs.map((q) => q.id), note.id, cd.id];
  const own = await A.get("/admin/check"); ok("the author has no Check & Publish screen", own.status === 404, own.status);
  await b.as(B);
  let r = await publishAll(all);
  ok("twelve listed; nothing opened: refused", r.listed === 12 && /at least 3/i.test(r.url) && (await ours()).every((x) => x.status === W), r.url);
  for (const q of qs.slice(0, 2)) await b.open(`/admin/check/mcq/${q.id}`); r = await publishAll(all);
  ok("two opened: still refused", /you opened 2/.test(r.url) && (await ours()).every((x) => x.status === W), r.url);
  await b.open(`/admin/check/mcq/${qs[2].id}`); await b.open("/admin/check"); await b.shot(join(OUT, HOST + "check-publish-all.webp"));
  r = await publishAll(all);
  qs = await rows("mcqs", "id,status,stem,key_point,public_id,reviewer_id");
  ok("three opened: one press publishes all ten questions, the notes and the flashcard", (await ours()).every((x) => x.status === "published") && /all=12/.test(r.url) && !/not=/.test(r.url), r.url);
  ok("public IDs follow the document; superadmin recorded", qs.every((q) => /^CME-\d+$/.test(q.public_id) && q.reviewer_id === boss.id));

  // ---- the student sees them ----
  await b.as(S); await b.open(`/qbank/start?topic=${topic}&mode=tutor`); await b.until("document.querySelector('.opts .opt')", 60000);
  const count = await b.js("document.querySelectorAll('.palette-grid .pal').length"); ok("the student gets the ten in Tutor Mode", count === 10, count);
  const target = qs.find((q) => q.stem === STEM).public_id;
  for (let i = 0; i < count && (await b.js("document.querySelector('.mcq-id').innerText")) !== target; i++) { await b.js(`document.querySelectorAll('.palette-grid .pal')[${i}].click()`); await b.sleep(400); }
  await b.js("document.querySelectorAll('.opts .opt')[1].click()"); await b.until("document.querySelector('.key-point')"); await b.sleep(1500);
  const shown = await b.js("document.querySelector('.runner-main').textContent");
  ok("the student reads all of it: stem, option, explanation, why-others-wrong, key point", ["stem", "option", "explanation", "why", ...(open26 ? ["key"] : [])].every((k) => shown.includes(`END-${k}`)));
  ok("no sideways scrolling with the long texts", await b.js("document.documentElement.scrollWidth <= innerWidth")); await b.shot(join(OUT, HOST + "student-long-texts.webp"), true);

  // ---- the doctor button: corner with notes closed, top bar with notes open, gliding between ----
  await b.open(`/session/${(await b.js("location.pathname")).split("/").pop()}`); await b.until("document.querySelector('.doctor')"); await b.sleep(1000);
  const spot = () => b.js("(() => { const r = document.querySelector('.doctor').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), fromRight: Math.round(innerWidth - r.right), fromBottom: Math.round(innerHeight - r.bottom) }; })()");
  const glide = async (press) => { await b.js("(() => { window.__d = []; const t0 = performance.now(); const f = () => { const r = document.querySelector('.doctor').getBoundingClientRect(); __d.push(Math.round(r.y)); if (performance.now() - t0 < 1500) requestAnimationFrame(f); }; requestAnimationFrame(f); })()"); await b.js(press); await b.sleep(1700); const d = await b.js("window.__d"), steps = new Set(d).size, jump = Math.max(0, ...d.map((v, i) => Math.abs(v - (d[i - 1] ?? v)))); return { steps, jump, way: Math.abs(d.at(-1) - d[0]) }; };
  const closed = await spot(); await b.shot(join(OUT, HOST + "doctor-notes-closed.webp"));
  const up = await glide("[...document.querySelectorAll('.notes-closed button')].find((x) => x.getClientRects().length).click()"); await b.until("document.querySelector('.notes-frame[data-ready]')", 60000); await b.sleep(1500);
  const open = await spot(); await b.shot(join(OUT, HOST + "doctor-notes-open.webp"));
  const down = await glide("document.querySelector('[aria-label=\"Close notes\"]').click()"); const again = await spot();
  ok("notes closed: bottom right corner", closed.fromRight <= 20 && closed.fromBottom <= 80 && closed.w === 68, JSON.stringify(closed));
  ok("notes open: in the top bar", open.y <= 20 && open.w === 48, JSON.stringify(open));
  ok("closing the notes brings it back to the same corner", JSON.stringify(again) === JSON.stringify(closed), JSON.stringify(again));
  ok("it glides both ways, no jump", [up, down].every((g) => g.way > 300 && g.steps >= 8 && g.jump < g.way / 2), JSON.stringify({ up, down }));
  await b.motion("reduce"); const still = await glide("[...document.querySelectorAll('.notes-closed button')].find((x) => x.getClientRects().length).click()"); ok("reduced motion: it moves at once", still.way > 300 && still.steps <= 3, JSON.stringify(still)); await b.motion("no-preference");

  // ---- the same item changed twice: one waiting change ----
  const changed = qs[4].id, edit = { ...one, id: changed, intent: "submit" };
  const pic = new File([await sharp({ create: { width: 200, height: 100, channels: 3, background: "#e8f1ff" } }).png().toBuffer()], "p.png", { type: "image/png" });
  await A.submit(`/admin/content/mcqs/${changed}`, 'name="stem"', { ...edit, stem: "TEST first change", image: pic });
  const first = await changes(changed); if (first[0]?.payload.new_image_key) files.add(first[0].payload.new_image_key);
  const form = (await A.get(`/admin/content/mcqs/${changed}`)).text; ok("the form opens with the waiting change and says so", form.includes("TEST first change") && /A change to this question is waiting/.test(form));
  await A.submit(`/admin/content/mcqs/${changed}`, 'name="stem"', { ...edit, stem: "TEST second change" });
  const two = await changes(changed);
  ok("changed twice: one waiting change, the newer text, the picture of the first still with it", first.length === 1 && two.length === 1 && two[0].payload.stem === "TEST second change" && !!two[0].payload.new_image_key && two[0].payload.new_image_key === first[0].payload.new_image_key, `${two.length} waiting`);
  await A.submit(`/admin/content/notes/${note.id}`, 'name="kind"', { kind: "master", topic, title: "TEST notes new file", file: pdf, intent: "submit" });
  await A.submit(`/admin/content/notes/${note.id}`, 'name="kind"', { kind: "revision", topic, title: "TEST notes renamed" });
  const nc = await changes(note.id); if (nc[0]?.payload.r2_key) files.add(nc[0].payload.r2_key);
  ok("notes changed twice: one waiting change with the new file and the newest title", nc.length === 1 && nc[0].payload.title === "TEST notes renamed" && !!nc[0].payload.r2_key && nc[0].payload.r2_key !== note.r2_key, `${nc.length} waiting`);
  await b.as(B); const edits = [two[0].id, nc[0].id];
  for (const id of edits) await b.open(`/admin/check/edit/${id}`); await b.open(`/admin/check/mcq/${qs[0].id}`);
  // only two waiting: both have to be opened
  r = await publishAll(edits);
  ok("separate changes go with Publish all too", /all=2/.test(r.url) && (await rows("mcqs", "id,stem")).find((q) => q.id === changed).stem === "TEST second change" && (await rows("notes", "id,title"))[0].title === "TEST notes renamed", r.url);

  // ---- a reviewer: own items stay, whatever the form says; the send-back note is not cut ----
  const mk = async (who, i) => { const id = must(await svc.from("mcqs").insert({ topic_id: topic, stem: `TEST reviewer round ${i}`, status: W, author_id: who }).select("id").single()).id; must(await svc.from("mcq_options").insert(["A", "B", "C", "D"].map((label, n) => ({ mcq_id: id, label, text: `TEST ${label}`, explanation: "TEST", is_correct: !n, position: n })))); return id; };
  const others = [await mk(author.id, 1), await mk(author.id, 2), await mk(author.id, 3)], mine = await mk(reviewer.id, 4);
  await b.as(V); for (const id of others) await b.open(`/admin/check/mcq/${id}`);
  r = await publishAll([...others, mine], [`mcq:${mine}`]);
  const st = await rows("mcqs", "id,status"), is = (id) => st.find((q) => q.id === id).status;
  ok("reviewer: the others are published, their own is not, even when put into the form", others.every((id) => is(id) === "published") && is(mine) === W && /all=3/.test(r.url), r.url);
  const back = long("note", 1200); await B.submit(`/admin/check/mcq/${mine}`, "Send back", { note: back });
  const n = must(await svc.from("mcqs").select("status,review_note").eq("id", mine).single()); ok("a long send-back note is kept whole", n.status !== W && n.review_note === back, `${n.review_note?.length} characters`);

  ok("the team's own waiting items are exactly as they were", (await theirs()) === before);
} catch (e) { ok("the run reached its end", false, e.stack); } finally {
  if (b) { if (b.errors.length) ok("no error on any page", false, b.errors[0]); await b.close(); }
  if (topic) {
    const m = await rows("mcqs", "id,image_r2_key"), n = await rows("notes", "id,r2_key"), c = await rows("flashcards", "id"), ids = [...m, ...n].map((x) => x.id);
    for (const x of [...n.map((y) => y.r2_key), ...m.map((y) => y.image_r2_key)]) if (x) files.add(x);
    await svc.from("content_edits").delete().in("target_id", [...ids, ...c.map((x) => x.id)]); await svc.from("content_chunks").delete().in("source_id", ids); await svc.from("attempts").delete().in("mcq_id", m.map((x) => x.id));
    for (const u of users) await svc.from("quiz_sessions").delete().eq("student_id", u.id);
    await svc.from("topic_progress").delete().eq("topic_id", topic); await svc.from("flashcards").delete().eq("topic_id", topic); await svc.from("notes").delete().eq("topic_id", topic); await svc.from("mcqs").delete().eq("topic_id", topic);
    for (const Key of files) await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key }));
    const { error } = await svc.from("topics").delete().eq("id", topic); ok("TEST topic, its content and files removed", !error, error?.message);
  }
  for (const u of users) await rmUser(u);
}
done();

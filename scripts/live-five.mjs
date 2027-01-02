// Proof of the five jobs of 31 Dec 2026: Word formatting, the Student Review role, search to the topic, resume on every route,
// hidden topics, and the superadmin's student preview.   node scripts/live-five.mjs word|role|search|resume|hidden|stale|preview|inside|find
// TEST content and TEST accounts only, all removed again. Needs migration 0027. Pictures go to docs/five-2026-12-31.
// "word" reads TEST-formatting.docx and word-1.png from WORD_DIR (a Word file made in Microsoft Word, and a picture of it).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { S3Client, DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { env } from "./live-env.mjs";
import { ANON, BASE, PASS, Session, URL_, done, mkUser, ok, openBrowser, rmUser, svc, testId } from "./live-lib.mjs";

const PART = process.argv[2], OUT = join("docs", "five-2026-12-31"), WORD = process.env.WORD_DIR ?? "../bench/word"; mkdirSync(OUT, { recursive: true });
const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT ?? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const users = [], keys = new Set(), browsers = [], topics = [], free = []; // free: what a part opened to Free students
let second; // publishing takes a second person
const checker = async () => (second ??= await person("ck", "reviewer"));
const must = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
const person = async (tag, role = "student", plan) => {
  const u = await mkUser(`five${tag}`, role); users.push(u);
  if (plan && plan !== "free") must(await svc.from("subscriptions").insert({ student_id: u.id, plan, ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "TEST live-five" }));
  return u;
};
const enter = (u, how = {}) => new Session(u).signIn({ mfa: u.role !== "student", ...how });
const screen = async (S, phone = false) => { const b = await openBrowser(); browsers.push(b); await b.size(phone ? 390 : 1440, phone ? 844 : 900, phone); await b.as(S); return b; };
const subject = async () => (must(await svc.from("subjects").select("id, modules!inner(title)").eq("title", "Physiology").eq("modules.title", "Foundation").single())).id;
async function topic(title) { const id = must(await svc.from("topics").insert({ id: testId(), subject_id: await subject(), title, position: 960 }).select("id").single()).id; topics.push(id); return id; }
/** A published set of notes with the 40 page TEST file. */
async function notes(topicId, kind, title, author, text) {
  const n = must(await svc.from("notes").insert({ topic_id: topicId, kind, title, r2_key: "pending", page_count: 40, text_status: "ready", extracted_text: text, author_id: author.id, status: "waiting_for_checking" }).select("id").single()).id, key = `notes/${n}/test.pdf`;
  keys.add(key); await s3.send(new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, Body: readFileSync("../bench/TEST-Book-Style-Notes.pdf"), ContentType: "application/pdf" }));
  must(await svc.from("notes").update({ r2_key: key, status: "published", reviewer_id: (await checker()).id }).eq("id", n).select("id"));
  must(await svc.from("content_chunks").insert({ source_type: "note", source_id: n, topic_id: topicId, page_from: 1, page_to: 1, chunk_index: 0, chunk_text: text }).select("id"));
  return n;
}
/** One published question, B is right. */
async function mcq(topicId, stem, author) {
  const id = must(await svc.from("mcqs").insert({ topic_id: topicId, stem, status: "waiting_for_checking", author_id: author.id }).select("id").single()).id;
  must(await svc.from("mcq_options").insert(["A", "B", "C", "D"].map((label) => ({ mcq_id: id, label, text: `TEST option ${label}`, explanation: `TEST explanation ${label}`, is_correct: label === "B" }))).select("id"));
  must(await svc.from("mcqs").update({ status: "published", reviewer_id: (await checker()).id }).eq("id", id).select("id"));
  return id;
}
const hidden = (html) => Object.fromEntries([...html.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)].map((m) => [m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&")]));
const formWith = (html, match) => [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => f.includes(match));
const post = (path, S, fields) => { const d = new FormData(); for (const [k, v] of Object.entries(fields)) d.append(k, v); return fetch(BASE + path, { method: "POST", body: d, headers: { cookie: S.hdr() }, redirect: "manual" }).then(async (r) => { await r.arrayBuffer(); return r.status; }); };

const parts = {
  // ---------------------------------------------------------------- Word import keeps the look of the file
  async word() {
    const id = await topic("TEST Topic Word look"), au = await person("au", "author"), re = await person("re", "reviewer"), st = await person("st", "student", "monthly");
    const [A, R, S] = [await enter(au), await enter(re), await enter(st)], b = await screen(A);
    await b.open(`/admin/content/mcqs/import?topic=${id}`); await b.file('form[aria-label="Import from Word"] input[type="file"]', join(process.cwd(), WORD, "TEST-formatting.docx"));
    await b.until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim().startsWith('Check the document') && !x.disabled)"); await b.press("Check the document"); await b.until("document.querySelector('.import-found, .answer.bad')", 120000); await b.sleep(500);
    ok("the file made in Microsoft Word reads without a problem", /1 question found/.test(await b.text()) && !(await b.js("document.querySelector('.import-problems, .answer.bad')")), (await b.text()).slice(0, 120));
    await b.shot(join(OUT, "word-import-preview.webp"), true);
    await b.press("Send for checking"); await b.until("location.search.includes('batch=') && document.querySelector('table.t tbody tr')", 60000);
    let row = must(await svc.from("mcqs").select("id,stem,formatted,explanation_image_r2_key,image_r2_key").eq("topic_id", id).single());
    keys.add(row.explanation_image_r2_key);
    ok("formatting is stored beside the plain words, which hold no tags", row.formatted && !/[<>]/.test(row.stem) && !!row.explanation_image_r2_key);
    await b.as(R); await b.open(`/admin/check/mcq/${row.id}`); await b.press("Publish"); await b.until("!location.pathname.includes('/mcq/')");
    ok("a second person publishes it", must(await svc.from("mcqs").select("status").eq("id", row.id).single()).status === "published");
    // ---- the student ----
    await b.as(S); await b.size(900, 1100); await b.open(`/qbank/start?topic=${id}&mode=tutor`); await b.until("document.querySelector('.opts .opt')"); const at = await b.js("location.pathname + location.search"), before = (await S.get(at)).text;
    ok("before an answer: no explanation, heading, table or wrong-answer text reaches the page", !/first paragraph|styled blue heading|TEST value 1|why A is wrong|bold key/.test(before));
    await b.js("[...document.querySelectorAll('.opts .opt')].find((x) => x.querySelector('b').innerText === 'B.').click()"); await b.until("document.querySelector('.opt-box.correct .why-pic')?.complete && document.querySelector('.key-point')"); await b.sleep(1800);
    const look = await b.js(`(() => { const why = document.querySelector('.opt-box.correct .why'), key = document.querySelector('.key-point'), rich = why.querySelector('.rich'), w = (e) => Number(getComputedStyle(e).fontWeight), blue = (e) => { const [r, g, b] = getComputedStyle(e).color.match(/\\d+/g).map(Number); return b > r + 60 && b > g + 40; };
      const find = (t) => [...rich.querySelectorAll('span, b, strong, i, em, p, div')].filter((e) => e.textContent.trim() === t).at(-1);
      return { styled: blue(find('TEST styled blue heading')), hand: blue(find('TEST blue bold heading made by hand')) && w(find('TEST blue bold heading made by hand')) >= 600, bold: w(find('bold phrase')) >= 600, italic: getComputedStyle(find('italic phrase')).fontStyle === 'italic',
        bullets: rich.querySelectorAll('ul > li').length, numbers: rich.querySelectorAll('ol > li').length, rows: rich.querySelectorAll('table tr').length, paragraphs: rich.querySelectorAll(':scope > p').length, gap: parseFloat(getComputedStyle(rich.querySelector(':scope > p')).marginBottom),
        picture: why.querySelector('.why-pic').naturalWidth > 0, key: [...key.querySelectorAll('strong')].some((e) => e.textContent.trim() === 'bold key' && w(e) >= 600), stem: [...document.querySelectorAll('.q-stem strong')].some((e) => e.textContent.trim() === 'correct' && w(e) >= 600), wrong: [...document.querySelectorAll('.why strong')].some((e) => e.textContent.trim() === 'bold word' && w(e) >= 600), option: [...document.querySelectorAll('.opts .opt *')].some((e) => e.textContent.trim() === 'two' && getComputedStyle(e).fontStyle === 'italic') }; })()`);
    ok("student: both headings blue, the hand-made one bold", look.styled && look.hand, JSON.stringify(look));
    ok("student: bold and italic in question, option, explanation, wrong answer and key point", look.bold && look.italic && look.stem && look.option && look.wrong && look.key, JSON.stringify(look));
    ok("student: separate paragraphs with space, a real bullet list, a real numbered list, the table and the diagram", look.paragraphs >= 2 && look.gap > 4 && look.bullets === 3 && look.numbers === 2 && look.rows === 3 && look.picture, JSON.stringify(look));
    await b.size(900, 1900); await b.sleep(400); await b.shot(join(OUT, "word-student.webp"), true);
    await b.size(390, 844, true); await b.sleep(400); ok("it fits a phone", await b.js("document.documentElement.scrollWidth <= innerWidth")); await b.shot(join(OUT, "word-student-phone.webp"), true);
    // ---- the file beside the site ----
    const left = await sharp(join(WORD, "word-1.png")).resize({ width: 760 }).png().toBuffer(), right = await sharp(join(OUT, "word-student.webp")).resize({ width: 760 }).png().toBuffer(), [l, r] = [await sharp(left).metadata(), await sharp(right).metadata()];
    await sharp({ create: { width: 1544, height: Math.max(l.height, r.height) + 44, channels: 3, background: "#8a94a6" } }).composite([{ input: Buffer.from('<svg width="1544" height="44" xmlns="http://www.w3.org/2000/svg"><g font-family="Arial" font-size="20" font-weight="700" fill="#fff"><text x="12" y="29">Microsoft Word file (page 1)</text><text x="796" y="29">Student view on the site</text></g></svg>'), top: 0, left: 0 }, { input: left, top: 44, left: 0 }, { input: right, top: 44, left: 784 }]).webp({ quality: 80 }).toFile(join(OUT, "word-beside-student.webp"));
    // ---- an edit in the panel wins over the stored look ----
    must(await svc.from("mcq_options").update({ explanation: "TEST plain text written later" }).eq("mcq_id", row.id).eq("label", "B").select("id"));
    await b.size(); await b.open(at); await b.until("document.querySelector('.opt-box.correct .why')"); await b.sleep(900);
    ok("a text changed later shows as changed, not the old formatted one", await b.js("(() => { const w = document.querySelector('.opt-box.correct .why'); return w.innerText.includes('TEST plain text written later') && !w.querySelector('table'); })()"));
    ok("no script error in the browser", !b.errors.length, b.errors[0]);
  },

  // ---------------------------------------------------------------- the Student Review role
  async role() {
    const id = await topic("TEST Topic Review"), au = await person("au", "author"), sr = await person("sr", "student_review"), boss = await person("boss", "superadmin"), st = await person("st", "student", "monthly");
    const q = await mcq(id, "TEST review question", au), n = await notes(id, "master", "TEST review notes", au, "TEST review words");
    const card = must(await svc.from("flashcards").insert({ topic_id: id, kind: "qa", front: "TEST review front", back: "TEST review back", status: "waiting_for_checking", author_id: au.id }).select("id").single()).id;
    const [A, V, B] = [await enter(au), await enter(sr), await enter(boss)], b = await screen(V);
    await b.open("/admin"); ok("the Student Review account lands on Review content", await b.until("location.pathname === '/admin/review'"));
    const menu = await b.js("[...new Set([...document.querySelectorAll('a[href^=\"/admin\"]')].map((a) => a.getAttribute('href').split('?')[0]))]");
    ok("its menu offers no students, content editing, checking, payments, settings or reports", !menu.some((h) => /students|content|check|settings|reports|payments/.test(h)), menu.join(" "));
    await b.open(`/admin/review?topic=${id}`); ok("it sees the notes, the MCQ and the flashcard of a topic", /TEST review notes[\s\S]*TEST review question[\s\S]*TEST review front/.test(await b.text()));
    await b.open(`/admin/review/note/${n}`); ok("notes are drawn in the site's reader", await b.until("document.querySelector('.pdf-wrap .textLayer span')", 60000));
    ok("no download link or button on the screen", await b.js("!document.querySelector('a[download], a[href*=\".pdf\"]') && !/download/i.test(document.querySelector('main').innerText)")); await b.shot(join(OUT, "review-notes.webp"));
    await b.open(`/admin/review/mcq/${q}`); ok("the MCQ reads with its answer and explanations, and no edit or publish button", await b.js("(() => { const t = document.querySelector('main').innerText; return t.includes('TEST explanation B') && ![...document.querySelectorAll('main button, main a')].some((x) => /publish|edit|save|delete|retire/i.test(x.innerText)); })()"));
    // ---- report ----
    await b.js("document.querySelector('input[value=\"wrong\"]').click()"); await b.fill('textarea[name="comment"]', "TEST option C is also true"); await b.press("Send report"); ok("it can report an item as not correct, with words", await b.until("location.search.includes('sent=1')"));
    await b.open(`/admin/review/card/${card}`); await b.js("document.querySelector('input[value=\"wrong\"]').click()"); await b.press("Send report"); ok("'not correct' without saying what is wrong is refused", await b.until("document.querySelector('main .error')?.innerText.includes('Please write what is wrong')"));
    await b.open(`/admin/review/card/${card}`); await b.js("document.querySelector('input[value=\"right\"]').click()"); await b.press("Send report"); await b.until("location.search.includes('sent=1')");
    const rows = must(await svc.from("review_reports").select("kind,is_correct,comment,status").eq("reviewer_id", sr.id).order("created_at"));
    ok("both reports are saved, the content itself is unchanged", rows.length === 2 && rows[0].kind === "mcq" && !rows[0].is_correct && rows[0].status === "open" && rows[1].status === "done" && must(await svc.from("mcqs").select("stem,status").eq("id", q).single()).stem === "TEST review question", JSON.stringify(rows));
    for (const [who, S] of [["author", A], ["superadmin", B]]) { const r = await S.get("/admin/review/reports"); ok(`the ${who} sees the report`, r.status === 200 && r.text.includes("TEST option C is also true"), r.status); }
    // ---- everything else is refused ----
    const closed = ["/admin/students", `/admin/students/${st.id}`, "/admin/students/export", "/admin/settings", "/admin/content", `/admin/content/mcqs/${q}`, "/admin/content/mcqs/import", "/admin/content/mcqs/import/template", "/admin/content/notes/new", `/admin/content/notes/${n}`, "/admin/check", `/admin/check/mcq/${q}`, "/admin/review/reports"];
    const got = []; for (const p of closed) { const r = await V.get(p); if (r.status === 200 && !/NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK|not-here|Page not found/.test(r.text) || /cme\.live\.fivest|TEST review question/.test(r.text) && !p.includes("/review")) got.push(`${p} ${r.status}`); }
    ok(`${closed.length} pages of students, payments, settings, team, editing, publishing, download and reports are all refused`, !got.length, got.join("; "));
    // the superadmin's own forms, sent with the reviewer's sign-in
    const pending = await mcq(id, "TEST waiting question", au); must(await svc.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", pending).select("id"));
    const check = (await B.get(`/admin/check/mcq/${pending}`)).text, publish = formWith(check, ">Publish<");
    for (const p of [`/admin/check/mcq/${pending}`, "/admin", "/admin/review"]) await post(p, V, hidden(publish));
    ok("the superadmin's Publish form sent by Student Review publishes nothing", !!publish && must(await svc.from("mcqs").select("status").eq("id", pending).single()).status === "waiting_for_checking");
    const report = must(await svc.from("review_reports").select("id").eq("reviewer_id", sr.id).eq("status", "open").single()).id, close = formWith((await B.get("/admin/review/reports")).text, report);
    await post("/admin/review", V, hidden(close));
    ok("it cannot close its own report", must(await svc.from("review_reports").select("status").eq("id", report).single()).status === "open");
    // the database, asked directly with its own sign-in
    const db = createClient(URL_, ANON, { auth: { persistSession: false } }); must(await db.auth.signInWithPassword({ email: sr.email, password: PASS }));
    await db.from("mcqs").update({ stem: "TEST changed" }).eq("id", q); await db.from("mcqs").update({ status: "published", reviewer_id: sr.id }).eq("id", pending); await db.from("notes").delete().eq("id", n);
    const peek = await Promise.all([db.from("profiles").select("id").neq("id", sr.id), db.from("payments").select("id"), db.from("review_reports").select("id"), db.from("subscriptions").select("id")]);
    ok("the database itself refuses: no edit, publish or delete; no other people, payments or reports", must(await svc.from("mcqs").select("stem").eq("id", q).single()).stem === "TEST review question" && must(await svc.from("mcqs").select("status").eq("id", pending).single()).status === "waiting_for_checking" && !!must(await svc.from("notes").select("id").eq("id", n).maybeSingle()) && peek.every((r) => r.error || !r.data.length), peek.map((r) => r.error?.code ?? r.data.length).join());
    // ---- the author and the superadmin still work ----
    const mine = await screen(A); await mine.open("/admin/review/reports"); await mine.press("Mark as done"); await mine.sleep(2500); ok("the author closes the report", must(await svc.from("review_reports").select("status,handled_by").eq("id", report).single()).handled_by === au.id);
    for (const [who, S, list] of [["author", A, ["/admin", `/admin/content?topic=${id}`, `/admin/content/mcqs/${q}`]], ["superadmin", B, ["/admin", "/admin/students", "/admin/settings", `/admin/check/mcq/${pending}`, "/admin/review"]]]) { const bad = []; for (const p of list) { const r = await S.get(p); if (r.status !== 200) bad.push(`${p} ${r.status}`); } ok(`the ${who}'s screens still open`, !bad.length, bad.join()); }
    await b.as(B); await b.open(`/admin/check/mcq/${pending}`); await b.press("Publish"); await b.until("!location.pathname.includes('/mcq/')"); ok("the superadmin still publishes", must(await svc.from("mcqs").select("status").eq("id", pending).single()).status === "published");
    ok("no script error in the browser", !b.errors.length && !mine.errors.length, b.errors[0] ?? mine.errors[0]);
  },

  // ---------------------------------------------------------------- search leads to the topic
  async search() {
    const word = "Quokka", secret = "xylophonic", au = await person("au", "author"), paid = await person("paid", "student", "monthly"), free = await person("free");
    const id = await topic(`TEST ${word} reflex`), m = await notes(id, "master", `TEST ${word} master notes`, au, `TEST the ${secret} pathway is written only here`), r = await notes(id, "revision", `TEST ${word} revision notes`, au, "TEST short words"); await mcq(id, "TEST search question", au);
    const [P, F] = [await enter(paid), await enter(free)], b = await screen(P);
    for (const phone of [false, true]) {
      const who = phone ? "phone" : "computer"; await b.size(phone ? 390 : 1440, phone ? 844 : 900, phone);
      await b.open(`/search?q=${word.toLowerCase()}`);
      ok(`${who}: the topic is the first result, with Open topic, both notes and its MCQs`, await b.js(`(() => { const s = document.querySelector('main section'), li = s?.querySelector('li'); return s?.getAttribute('aria-label') === 'Topics' && li.innerText.includes('${word} reflex') && /Open topic[\\s\\S]*Master[\\s\\S]*Revision[\\s\\S]*1 MCQ/.test(li.innerText) && li.getBoundingClientRect().top < innerHeight; })()`));
      await b.shot(join(OUT, `search-${who}.webp`));
      console.log("      first result:", await b.js("document.querySelector('.topic-hits li')?.innerText.replace(/\\s+/g, ' ')"));
      await b.js("[...document.querySelectorAll('.topic-hits a')].find((a) => a.innerText.trim() === 'Open topic').click()"); await b.until(`location.pathname === '/topic/${id}' && !document.querySelector('.sk')`); await b.sleep(900);
      ok(`${who}: the topic opens with its notes and MCQs on the first screen`, await b.js(`(() => { const seen = (h) => [...document.querySelectorAll('main a')].some((a) => a.getAttribute('href')?.startsWith(h) && a.getBoundingClientRect().top < innerHeight && a.getClientRects().length); return seen('/read/note/${m}') && seen('/qbank/start?topic=${id}'); })()`));
      await b.shot(join(OUT, `topic-${who}.webp`));
      ok(`${who}: nothing slides sideways`, await b.js("document.documentElement.scrollWidth <= innerWidth"));
    }
    const timed = async (path) => { const all = []; for (let i = 0; i < 7; i++) { const t = performance.now(); await P.get(path); all.push(Math.round(performance.now() - t)); } return all.sort((x, y) => x - y)[3]; };
    const found = await timed(`/search?q=${word}`), list = await timed("/notes"); // the line to the database sets both; search must not add much to it
    ok("search is about as quick as the Notes list on the same line (median)", found < list * 1.5, `search ${found} ms, Notes ${list} ms`);
    const byText = (await P.get(`/search?q=${secret}`)).text; ok("paid: words inside the notes lead to the topic and the note", byText.includes(`/topic/${id}`) && byText.includes(`/read/note/${m}`) && byText.includes("pathway is written"));
    // ---- Free: locked content does not come through ----
    const t = (await F.get(`/search?q=${word}`)).text, inside = (await F.get(`/search?q=${secret}`)).text;
    ok("free: the topic shows, its notes and MCQs are locks to the plans, with no way in", t.includes(`/topic/${id}`) && !t.includes(`/read/note/${m}`) && !t.includes(`/read/note/${r}`) && !t.includes(`/qbank/start?topic=${id}`) && t.includes("lock-chip"));
    ok("free: words from inside locked notes find nothing and show nothing", !inside.includes("pathway is written") && !inside.includes(`/read/note/${m}`) && inside.includes("Nothing found"));
    ok("free: the topic page and the note address do not open the locked notes", !(await F.get(`/topic/${id}`)).text.includes(`/read/note/${m}`) && !/pdf-wrap|X-Amz-Signature/.test((await F.get(`/read/note/${m}`)).text));
    ok("no script error in the browser", !b.errors.length, b.errors[0]);
  },

  // ---------------------------------------------------------------- reading on where one stopped: Tutor Mode, search, two devices
  async resume() {
    const au = await person("au", "author"), st = await person("st", "student", "monthly"), id = await topic("TEST Numbat topic"), n = await notes(id, "master", "TEST Numbat notes", au, "TEST numbat words"); await mcq(id, "TEST numbat question", au);
    const L = await enter(st), lap = await screen(L), Ph = await enter(st, { phone: true }), phone = await screen(Ph, true);
    const rows = async () => must(await svc.from("note_positions").select("page,part,updated_at").eq("student_id", st.id).eq("note_id", n));
    const saved = async (page) => { for (let i = 0; i < 30; i++) { const r = (await rows())[0]; if (r?.page === page) return true; await new Promise((x) => setTimeout(x, 300)); } return false; };
    const DOC = "(document.querySelector('iframe.notes-frame')?.contentDocument ?? document)";
    /** The page that fills most of the reading area. */
    const at = (b) => b.js(`(() => { const d = ${DOC}, h = d.defaultView.innerHeight; let best = 0, page = 0; d.querySelectorAll('.pdf-page').forEach((p, i) => { const r = p.getBoundingClientRect(), seen = Math.min(r.bottom, h) - Math.max(r.top, 0); if (seen > best) { best = seen; page = i + 1; } }); return page; })()`);
    const read = async (b, page) => { await b.js(`${DOC}.querySelectorAll('.pdf-page')[${page - 1}].scrollIntoView({ block: 'start', behavior: 'instant' })`); await b.sleep(200); await b.js(`(() => { const d = ${DOC}, p = d.querySelectorAll('.pdf-page')[${page - 1}]; let el = p.parentElement; while (el && !(el.scrollHeight > el.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement; (el ?? d.defaultView).scrollBy({ top: p.getBoundingClientRect().height * 0.3, behavior: 'instant' }); })()`); return saved(page); };
    const ready = (b) => b.until(`${DOC}.querySelectorAll('.pdf-page').length > 1 && ${DOC}.querySelector('.textLayer span')`, 60000).then(() => b.sleep(1500));
    const notesRoute = async (b) => { await b.open(`/read/note/${n}`); await ready(b); };
    const tutor = async (b) => { await b.open(`/qbank/start?topic=${id}&mode=tutor`); await b.until("document.querySelector('.opts .opt')"); if (!(await b.press("Open notes"))) await b.js("[...document.querySelectorAll('button')].find((x) => /open notes|^notes$/i.test(x.innerText.trim()))?.click()"); await b.until("document.querySelector('iframe.notes-frame')?.hasAttribute('data-ready')", 60000); await ready(b); };
    const search = async (b) => { await b.open("/search?q=numbat"); await b.js(`document.querySelector('.topic-hits a[href="/read/note/${n}"]').click()`); await b.until("location.pathname.startsWith('/read/note/')"); await ready(b); };

    await notesRoute(lap); ok("first opening starts at page 1", (await at(lap)) === 1); ok("Notes, laptop: page 3 is saved while reading", await read(lap, 3));
    await tutor(lap); ok("Tutor Mode, laptop: the notes open at page 3, where the Notes section left them", (await at(lap)) === 3, await at(lap));
    ok("Tutor Mode, laptop: page 7 is saved", await read(lap, 7));
    ok("one saved place for this note, not two", (await rows()).length === 1);
    await search(lap); ok("from search, laptop: page 7, where Tutor Mode left it", (await at(lap)) === 7, await at(lap));
    await notesRoute(lap); ok("Notes, laptop: page 7", (await at(lap)) === 7, await at(lap));
    await search(phone); ok("from search, phone: page 7 of the laptop", (await at(phone)) === 7, await at(phone));
    ok("phone reads on to page 11", await read(phone, 11));
    await tutor(phone); ok("Tutor Mode, phone: page 11", (await at(phone)) === 11, await at(phone)); await phone.shot(join(OUT, "resume-tutor-phone.webp"));
    await tutor(lap); ok("Tutor Mode, laptop again: page 11 of the phone", (await at(lap)) === 11, await at(lap));
    // ---- a laptop tab that stays open while the phone goes back to a place the laptop had already seen ----
    await notesRoute(lap); await read(lap, 5); await lap.js("document.querySelector('.crumbs a[href=\"/notes\"]').click()"); await lap.until("location.pathname === '/notes'"); await lap.sleep(800);
    await notesRoute(phone); await read(phone, 11);
    await lap.js(`(document.querySelector('a[href="/read/note/${n}"]') ?? Object.assign(document.body.appendChild(document.createElement('a')), { href: '/read/note/${n}' })).click()`); await lap.until(`location.pathname.includes('${n}') && document.querySelector('.pdf-wrap')`); await ready(lap);
    ok("a laptop tab left open: it goes where the phone is now, also when it has been there before", (await at(lap)) === 11, await at(lap));
    // ---- the open tab went back to the start itself once; later the phone does the same ----
    await notesRoute(lap); await lap.click(".read-place button"); await lap.sleep(2500); await read(lap, 5); await lap.js("document.querySelector('.crumbs a[href=\"/notes\"]').click()"); await lap.until("location.pathname === '/notes'"); await lap.sleep(800);
    await notesRoute(phone); await read(phone, 9); await phone.click(".read-place button"); await phone.sleep(2500); await saved(1);
    await lap.js(`(document.querySelector('a[href="/read/note/${n}"]') ?? Object.assign(document.body.appendChild(document.createElement('a')), { href: '/read/note/${n}' })).click()`); await lap.until(`location.pathname.includes('${n}') && document.querySelector('.pdf-wrap')`); await ready(lap);
    ok("a laptop tab left open also follows the phone back to the start", (await at(lap)) === 1, await at(lap));
    await read(phone, 11);
    // ---- Back to start ----
    await notesRoute(phone); await phone.click(".read-place button"); await phone.sleep(2500); ok("Back to start goes to page 1 and is kept", (await at(phone)) === 1 && (await saved(1)), JSON.stringify(await rows()));
    await lap.open("/notes"); await tutor(lap); ok("after that, Tutor Mode on the laptop starts at page 1", (await at(lap)) === 1, await at(lap));
    await search(lap); ok("and so does search", (await at(lap)) === 1, await at(lap));
    ok("no script error in either browser", !lap.errors.length && !phone.errors.length, lap.errors[0] ?? phone.errors[0]);
  },

  // ---------------------------------------------------------------- a hidden topic is gone for students, not for the team
  async hidden() {
    const au = await person("au", "author"), title = "TEST Wombat topic", secret = "quixotical", MARK = /TEST Wombat/, id = await topic(title);
    const n = await notes(id, "master", "TEST Wombat notes", au, `TEST ${secret} words`), q = await mcq(id, "TEST Wombat question", au), sub = await subject();
    const card = must(await svc.from("flashcards").insert({ topic_id: id, kind: "qa", front: "TEST Wombat card", back: "TEST", status: "waiting_for_checking", author_id: au.id }).select("id").single()).id;
    must(await svc.from("flashcards").update({ status: "published", reviewer_id: (await checker()).id }).eq("id", card).select("id"));
    free.push(n, q); must(await svc.from("free_preview").insert([{ kind: "note", item_id: n }, { kind: "mcq", item_id: q }]).select("item_id"));
    const option = must(await svc.from("mcq_options").select("id").eq("mcq_id", q).eq("label", "A").single()).id;
    const people = [];
    for (const plan of ["free", "monthly", "yearly"]) { // each keeps things from the time when the topic was shown
      const u = await person(plan, "student", plan), S = await enter(u);
      const session = async (mode, done) => must(await svc.from("quiz_sessions").insert({ student_id: u.id, area: "qbank", mode, config: {}, question_ids: [q], answers: { [q]: { o: option } }, finished_at: done ? new Date().toISOString() : null }).select("id").single()).id;
      const open = await session("tutor", false), past = await session("practice", true);
      must(await svc.from("attempts").insert({ student_id: u.id, mcq_id: q, topic_id: id, chosen_option_id: option, is_correct: false, seconds: 5, mode: "practice", area: "qbank", session_id: past }).select("mcq_id"));
      must(await svc.from("bookmarks").insert([{ student_id: u.id, target_type: "mcq", target_id: q }, { student_id: u.id, target_type: "note", target_id: n }]).select("id"));
      must(await svc.from("highlights").insert({ student_id: u.id, note_id: n, selected_text: "TEST Wombat highlight" }).select("id"));
      must(await svc.from("own_notes").insert({ student_id: u.id, topic_id: id, body: "TEST Wombat own line" }).select("id"));
      people.push({ plan, u, S, open, past });
    }
    const A = await enter(au), show = async (status) => { await A.submit("/admin/content", `aria-label="Name of ${title}"`, { title, status }); return must(await svc.from("topics").select("status").eq("id", id).single()).status; };
    const lists = ["/", "/browse", "/notes", "/qbank", "/flashcards", "/quiz-builder", "/planner/new", "/analytics", "/bookmarks", "/bookmarks?show=mistakes", "/bookmarks?show=notes", "/bookmarks?show=highlights", "/search?q=wombat", `/search?q=${secret}`];
    const bp = must(await svc.from("subjects").select("module_id, modules!inner(block_id)").eq("id", sub).single()); lists.push(`/browse/${bp.modules.block_id}?module=${bp.module_id}&subject=${sub}`, `/qbank?subject=${sub}`, `/flashcards?subject=${sub}`);
    ok("before hiding: the topic is in search for every plan", (await Promise.all(people.map(async (p) => MARK.test((await p.S.get("/search?q=wombat")).text)))).every(Boolean));
    ok("the author hides the topic in the admin panel", (await show("hidden")) === "hidden");
    for (const { plan, u, S, open, past } of people) {
      const who = plan[0].toUpperCase() + plan.slice(1), seen = [];
      for (const p of lists) if (MARK.test((await S.get(p)).text)) seen.push(p);
      ok(`${who}: nowhere in ${lists.length} lists and searches`, !seen.length, seen.join(" "));
      const links = [`/topic/${id}`, `/read/note/${n}`, `/read/topic/${id}?kind=master&embed=1`, `/flashcards/review?topic=${id}`, `/session/${open}`, `/session/${past}/result`, `/session/${past}`], got = [];
      for (const p of links) { const r = await S.get(p); if (MARK.test(r.text) || /X-Amz-Signature/.test(r.text)) got.push(p.replace(/[0-9a-f-]{36}/g, "…")); }
      for (const p of [`/qbank/start?topic=${id}&mode=tutor`, `/qbank/start?mcq=${q}&mode=tutor`, "/qbank/review/retry?mode=tutor"]) { const to = (await S.get(p)).loc ?? ""; const s = /\/session\/([0-9a-f-]{36})/.exec(to)?.[1]; if (s && must(await svc.from("quiz_sessions").select("question_ids").eq("id", s).single()).question_ids.includes(q)) got.push(p.replace(/[0-9a-f-]{36}/g, "…")); }
      ok(`${who}: direct links show nothing and start nothing`, !got.length, got.join(" "));
      const place = await fetch(`${BASE}/api/reading`, { method: "POST", headers: { cookie: S.hdr(), "content-type": "application/json" }, body: JSON.stringify({ note: n, page: 2, part: 0 }) });
      const db = createClient(URL_, ANON, { auth: { persistSession: false } }); must(await db.auth.signInWithPassword({ email: u.email, password: PASS }));
      const raw = await Promise.all([db.from("topics").select("id").eq("id", id), db.from("mcqs").select("stem").eq("topic_id", id), db.from("mcq_options").select("id").eq("mcq_id", q), db.from("notes").select("id").eq("topic_id", id), db.rpc("search_content", { q: "wombat" }), db.rpc("notes_catalog")]);
      const rows = raw.map((r, i) => (r.data ?? []).filter((x) => i < 4 || x.id === n || x.id === id || x.topic_id === id).length);
      ok(`${who}: the database gives nothing of it (topic, MCQ, options, notes, search, catalogue), and no place is saved`, rows.every((x) => !x) && place.status === 404, `${rows.join()} place ${place.status}`);
    }
    const panel = (await A.get("/admin/content")).text;
    ok("the team still sees it in the panel, marked Hidden", panel.includes(title) && /status-pill hidden/.test(panel) && (await A.get(`/admin/content/mcqs/${q}`)).text.includes("TEST Wombat question"));
    ok("the author shows it again", (await show("active")) === "active");
    for (const { plan, S, past } of people) ok(`${plan}: everything is back`, MARK.test((await S.get("/search?q=wombat")).text) && (await S.get(`/topic/${id}`)).text.includes(title) && MARK.test((await S.get(`/session/${past}/result`)).text) && MARK.test((await S.get("/bookmarks?show=highlights")).text));
  },

  // ---------------------------------------------------------------- Save on an out-of-date form must not unhide
  async stale() {
    const au = await person("au", "author"), title = "TEST Stale topic", id = await topic(title), A = await enter(au), b = await screen(A);
    const status = async () => must(await svc.from("topics").select("status").eq("id", id).single()).status, name = `Name of ${title}`;
    const save = (t) => b.js(`(() => { const i = document.querySelector('input[aria-label="${name}"]'); i.form.querySelector('button').click(); })()`);
    await b.open("/admin/content"); // the form opens saying Shown
    must(await svc.from("topics").update({ status: "hidden" }).eq("id", id).select("id")); // hidden somewhere else
    await b.fill(`input[aria-label="${name}"]`, `${title} renamed`); await save(); await b.until("document.body.innerText.includes('Saved.')", 30000);
    const row = must(await svc.from("topics").select("status,title").eq("id", id).single());
    ok("Save on an out-of-date form renames the topic but it stays hidden", row.status === "hidden" && row.title === `${title} renamed`, JSON.stringify(row));
    await b.open("/admin/content"); await b.js(`(() => { const s = document.querySelector('input[aria-label="Name of ${title} renamed"]').form.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'active'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await b.js(`document.querySelector('input[aria-label="Name of ${title} renamed"]').form.querySelector('button').click()`); await b.until("document.body.innerText.includes('Shown to students')", 30000);
    ok("choosing Shown on purpose still shows it", (await status()) === "active");
    await b.open("/admin/content"); must(await svc.from("topics").update({ status: "hidden" }).eq("id", id).select("id")); must(await svc.from("topics").update({ status: "active" }).eq("id", id).select("id")); must(await svc.from("topics").update({ status: "hidden" }).eq("id", id).select("id"));
    await b.js(`(() => { const s = document.querySelector('input[aria-label="Name of ${title} renamed"]').form.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'hidden'); s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('input[aria-label="Name of ${title} renamed"]').form.querySelector('button').click(); })()`); await b.until("document.body.innerText.includes('Hidden from students')", 30000);
    ok("choosing Hidden on purpose hides it", (await status()) === "hidden");
    ok("no script error in the browser", !b.errors.length, b.errors[0]);
  },

  // ---------------------------------------------------------------- the superadmin's student preview
  async preview() {
    const boss = await person("boss", "superadmin"), au = await person("au", "author"), sr = await person("sr", "student_review");
    const id = await topic("TEST Bilby topic"), n = await notes(id, "master", "TEST Bilby notes", au, "TEST bilby words"), q = await mcq(id, "TEST bilby question", au);
    const waiting = await mcq(id, "TEST bilby waiting", au); must(await svc.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", waiting).select("id"));
    const [B, A, V] = [await enter(boss), await enter(au), await enter(sr)], b = await screen(B);
    const trail = async () => Object.fromEntries(await Promise.all([["quiz_sessions", "student_id"], ["attempts", "student_id"], ["note_positions", "student_id"], ["topic_progress", "student_id"], ["daily_activity", "student_id"], ["bookmarks", "student_id"], ["payments", "student_id"], ["subscriptions", "student_id"], ["mock_sessions", "student_id"]].map(async ([t, c]) => [t, (await svc.from(t).select("*", { count: "exact", head: true }).eq(c, boss.id)).count])));
    const before = await trail(), bar = () => b.js("document.querySelector('.preview-bar')?.innerText.replace(/\\s+/g, ' ') ?? ''");
    for (const plan of ["free", "monthly", "yearly"]) {
      const Plan = plan[0].toUpperCase() + plan.slice(1);
      await b.open("/admin"); await b.js(`[...document.querySelectorAll('button[name="plan"]')].find((x) => x.value === '${plan}').click()`); await b.until("document.querySelector('.preview-bar')"); await b.sleep(900);
      ok(`${plan}: the student dashboard opens under a banner that names the plan and has an exit`, new RegExp(`Preview: ${Plan} student[\\s\\S]*Exit preview`).test(await bar()), await bar()); await b.shot(join(OUT, `preview-${plan}.webp`));
      B.jar.cme_preview = `${plan}.${boss.id}`;
      const [plans, topicPage, note] = [(await B.get("/plans")).text, (await B.get(`/topic/${id}`)).text, (await B.get(`/read/note/${n}`)).text];
      ok(`${plan}: the notes are ${plan === "free" ? "locked" : "open"}, as for a ${Plan} student`, plan === "free" ? !topicPage.includes(`/read/note/${n}`) && !/X-Amz-Signature|test\.pdf/.test(note) : topicPage.includes(`/read/note/${n}`) && /test\.pdf/.test(note));
      ok(`${plan}: the banner stands on plans and notes too`, plans.includes("preview-bar") && note.includes("preview-bar"));
      // ---- nothing changes ----
      await b.open(`/read/note/${n}`); if (plan !== "free") { await b.until("document.querySelector('.textLayer span')", 60000); await b.js("document.querySelectorAll('.pdf-page')[4].scrollIntoView()"); await b.sleep(2500); }
      await b.open(`/qbank/start?topic=${id}&mode=tutor`); ok(`${plan}: starting a quiz opens a look-only run, not a saved session`, await b.until("location.pathname === '/preview/session'"), await b.js("location.pathname"));
      await B.get("/qbank/review/retry"); await B.get("/plans/pay?plan=monthly&code=TESTCODE");
      const tries = [];
      for (const [path, init] of [["/api/reading", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: n, page: 3, part: 0.2 }) }], [`/topic/${id}`, { method: "POST", headers: { "next-action": "0".repeat(40), "content-type": "text/plain" }, body: "[]" }], ["/plans/pay?plan=monthly", { method: "POST", body: new URLSearchParams({ a: "1" }) }], ["/login", { method: "POST", headers: { "next-action": "0".repeat(40), "content-type": "text/plain" }, body: "[]" }], ["/welcome", { method: "POST", body: new URLSearchParams({ a: "1" }) }], ["/admin/check", { method: "PUT" }], [`/admin/check/mcq/${waiting}`, { method: "DELETE" }]]) {
        const r = await fetch(BASE + path, { ...init, redirect: "manual", headers: { cookie: B.hdr(), ...init.headers } }); await r.arrayBuffer(); if (r.status !== 403) tries.push(`${init.method} ${path} ${r.status}`); }
      ok(`${plan}: every attempt to send something is refused by the server`, !tries.length, tries.join("; "));
      const admin = await B.get("/admin"); ok(`${plan}: the admin panel is closed until the preview is left`, admin.status >= 300 && admin.status < 400 || /NEXT_REDIRECT/.test(admin.text), admin.status);
      await b.open("/"); await b.js("[...document.querySelectorAll('.preview-bar a')].find((a) => a.innerText.includes('Exit')).click()"); ok(`${plan}: Exit preview leads back to the admin panel`, await b.until("location.pathname === '/admin' && !document.querySelector('.preview-bar')")); delete B.jar.cme_preview;
    }
    // the database, asked directly by the previewing superadmin
    const db = createClient(URL_, ANON, { auth: { persistSession: false }, global: { headers: { "x-cme-preview": "free" } } }); must(await db.auth.signInWithPassword({ email: boss.email, password: PASS }));
    await db.from("mcqs").update({ status: "published", reviewer_id: boss.id }).eq("id", waiting);
    ok("the database treats the previewing superadmin as a student: no publishing, no other people", must(await svc.from("mcqs").select("status").eq("id", waiting).single()).status === "waiting_for_checking" && !((await db.from("profiles").select("id").neq("id", boss.id)).data ?? []).length);
    ok("after three previews the account has no new attempt, session, place, progress, bookmark or payment", JSON.stringify(await trail()) === JSON.stringify(before), JSON.stringify(await trail()));
    ok("and the superadmin works as before", (await B.get("/admin/students")).status === 200);
    // ---- nobody else ----
    for (const [who, S, u] of [["author", A, au], ["Student Review", V, sr]]) {
      const status = await post("/admin/student-preview", S, { plan: "yearly" }), jar = (await fetch(`${BASE}/admin/student-preview`, { method: "POST", body: new URLSearchParams({ plan: "yearly" }), headers: { cookie: S.hdr() }, redirect: "manual" })).headers.getSetCookie().join();
      S.jar.cme_preview = `yearly.${u.id}`; const page = await S.get("/");
      ok(`${who}: cannot start the preview, and a forged cookie does nothing`, !/cme_preview=yearly/.test(jar) && !page.text.includes("preview-bar"), `${status} ${page.status}`); delete S.jar.cme_preview;
    }
    ok("no script error in the browser", !b.errors.length, b.errors[0]);
  },

  // ---------------------------------------------------------------- inside the student preview: Tutor Mode, Practice, flashcards, and nothing saved
  async inside() {
    const boss = await person("inboss", "superadmin"), au = await person("inau", "author");
    const id = await topic("TEST Inside topic"), n = await notes(id, "master", "TEST Inside notes", au, "TEST inside words"), q1 = await mcq(id, "TEST inside question one", au), q2 = await mcq(id, "TEST inside question two", au);
    const cards = [];
    for (const t of ["one", "two"]) { const c = must(await svc.from("flashcards").insert({ topic_id: id, kind: "qa", front: `TEST inside card ${t}`, back: `TEST inside back ${t}`, status: "waiting_for_checking", author_id: au.id }).select("id").single()).id; must(await svc.from("flashcards").update({ status: "published", reviewer_id: (await checker()).id }).eq("id", c).select("id")); cards.push(c); }
    const B = await enter(boss), b = await screen(B);
    const tables = [["quiz_sessions", "student_id"], ["attempts", "student_id"], ["note_positions", "student_id"], ["topic_progress", "student_id"], ["daily_activity", "student_id"], ["bookmarks", "student_id"], ["flashcard_reviews", "student_id"], ["highlights", "student_id"], ["own_notes", "student_id"], ["study_plans", "student_id"], ["payments", "student_id"], ["subscriptions", "student_id"], ["mock_sessions", "student_id"], ["ai_conversations", "student_id"]];
    const trail = async () => Object.fromEntries(await Promise.all(tables.map(async ([t, c]) => { const r = await svc.from(t).select("*", { count: "exact", head: true }).eq(c, boss.id); return [t, r.error ? "n/a" : r.count]; })));
    const before = await trail(), text = () => b.js("document.body.innerText"), click = (what) => b.js(`(() => { const hit = [...document.querySelectorAll('button, [role=radio], label, a')].filter((x) => x.innerText?.includes(${JSON.stringify(what)}) && x.getClientRects().length).sort((x, y) => x.innerText.length - y.innerText.length).filter((x, i, a) => x.innerText.length === a[0].innerText.length).pop(); hit?.click(); return !!hit; })()`);
    await b.open("/admin"); await b.js(`[...document.querySelectorAll('button[name="plan"]')].find((x) => x.value === 'monthly').click()`); await b.until("document.querySelector('.preview-bar')"); await b.sleep(900);
    // Tutor Mode
    await b.open(`/qbank?topic=${id}`); await b.sleep(900); await b.shot(join(OUT, "inside-1-topic.webp"));
    await b.open(`/qbank/start?topic=${id}&mode=tutor`); ok("Tutor Mode opens on the question", await b.until("document.body.innerText.includes('TEST inside question')"), (await text()).slice(0, 200));
    const stem = (await text()).includes("question one") ? "one" : "two"; await b.shot(join(OUT, "inside-2-tutor-question.webp"));
    ok("it shows the options and the preview banner, and no answer yet", /TEST option A/.test(await text()) && /TEST option D/.test(await text()) && !/TEST explanation/.test(await text()) && await b.js("!!document.querySelector('.preview-bar')"));
    await click("TEST option A"); ok("answering shows the right answer and the explanation", await b.until("document.body.innerText.includes('TEST explanation')"), (await text()).slice(0, 300)); await b.shot(join(OUT, "inside-3-tutor-explained.webp"));
    await click("Open notes"); ok("the notes open beside the question and show the pages", await b.until("document.querySelector('iframe.notes-frame')"));
    const frameText = () => b.js("(() => { try { const d = document.querySelector('iframe.notes-frame').contentDocument; return d.body.innerText + ' | pages:' + d.querySelectorAll('canvas, img').length; } catch { return 'x'; } })()");
    ok("the notes pages are drawn in the frame (not still opening)", await b.until("(() => { try { const d = document.querySelector('iframe.notes-frame').contentDocument; return !d.body.innerText.includes('Opening the notes') && d.querySelectorAll('canvas, img').length > 0; } catch { return false; } })()"), await frameText());
    await b.shot(join(OUT, "inside-4-tutor-notes.webp"));
    await click("Next"); ok("Next moves to the other question", await b.until(`document.body.innerText.includes('question ${stem === "one" ? "two" : "one"}')`)); await b.shot(join(OUT, "inside-5-tutor-next.webp"));
    // Practice
    await b.open(`/qbank/start?topic=${id}&mode=practice`); ok("Practice Mode opens", await b.until("document.body.innerText.includes('TEST inside question')"));
    await click("TEST option B"); await b.sleep(900); ok("Practice shows no answer before the end", !/TEST explanation/.test(await text())); await b.shot(join(OUT, "inside-6-practice.webp"));
    await click("Next"); await b.sleep(600); await click("TEST option A"); await b.sleep(600);
    await click("Finish session"); await b.sleep(600); await click("Finish session"); ok("finishing shows the result without saving", await b.until("location.pathname === '/preview/result' && document.body.innerText.includes('right')"), await b.js("location.href")); await b.shot(join(OUT, "inside-7-practice-result.webp"));
    // Flashcards
    await b.open(`/flashcards/review?topic=${id}`); ok("Review all shows a card", await b.until("document.body.innerText.includes('TEST inside')"), (await text()).slice(0, 200)); const first = (await text()).match(/card (one|two)/)?.[1];
    await click("Next"); await b.sleep(1500); await click("Next"); await b.sleep(900); await b.shot(join(OUT, "inside-8-cards-review.webp"));
    await b.open(`/flashcards/study?topic=${id}`); ok("Study shows a card", await b.until("document.body.innerText.includes('TEST inside card')")); const one = (await text()).match(/card (one|two)/)?.[1];
    await click("Show answer"); ok("flipping shows the back", await b.until("document.body.innerText.includes('TEST inside back')")); await b.until("[...document.querySelectorAll('.rate')].some((x) => !x.disabled && x.innerText.includes('Good'))"); await click("Good"); await b.until(`document.body.innerText.includes("card ${one === "one" ? "two" : "one"}")`);
    ok("rating moves on to the other card", (await text()).includes(`card ${one === "one" ? "two" : "one"}`), (await text()).slice(0, 200)); await b.shot(join(OUT, "inside-9-cards-study.webp"));
    // the server refuses every write, and the account has nothing new
    for (const path of ["/api/reading", "/qbank", "/flashcards/study"]) { const r = await fetch(BASE + path, { method: "POST", body: "{}", headers: { cookie: `${B.hdr()}; cme_preview=monthly.${boss.id}`, "content-type": "application/json" }, redirect: "manual" }); ok(`a write to ${path} while previewing is refused`, r.status === 403, r.status); }
    const keyAsStudent = await fetch(`${BASE}/preview/data?op=key&mcq=${q1}`, { headers: { cookie: B.hdr() }, redirect: "manual" }); ok("the preview data route refuses an admin who is not previewing", keyAsStudent.status === 404, keyAsStudent.status);
    const after = await trail(); ok("the account has no new session, attempt, position, progress, bookmark, card grade, note, highlight, plan or payment", JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before, after }));
    ok("no script error in the browser", !b.errors.length, b.errors[0]);
  },

  // ---------------------------------------------------------------- search by the full name, and reader controls that stay on screen
  async find() {
    const au = await person("au", "author"), st = await person("st", "student", "monthly");
    const id = await topic("TEST Quokka Transport Across Cell Membrane"), other = await topic("TEST Quokka membrane: cell transport across it"), n = await notes(id, "master", "TEST Quokka notes", au, "TEST quokka words");
    const L = await enter(st), b = await screen(L);
    const first = async (q) => { await b.open(`/search?q=${encodeURIComponent(q)}`); return b.js("document.querySelector('.topic-hits li b')?.innerText ?? 'Nothing'"); };
    for (const q of ["TEST Quokka Transport Across Cell Membrane", "Quokka Transport Across Cell Membrane", "quokka transport across the cell membrane", "  Quokka   Transport Across  Cell Membrane ", "Quokka Transport-Across Cell Membrane"]) { const got = await first(q); ok(`search "${q}" puts the topic first`, got === "TEST Quokka Transport Across Cell Membrane", got); }
    await first("Quokka Transport Across Cell Membrane"); await b.shot(join(OUT, "find-search.webp"));
    ok("a name that is not there still finds nothing", (await first("Quokka mitochondria")) === "Nothing");
    const where = "(() => { const e = document.querySelector('.reader-tools button[aria-label=\"Full screen\"]'); if (!e) return 'no button'; const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && e.contains(hit) ? 'ok' : `hidden at ${Math.round(r.top)}`; })()";
    const ready = () => b.until("document.querySelectorAll('.pdf-page').length > 1 && document.querySelector('.textLayer span')", 60000).then(() => b.sleep(1500));
    await b.open(`/read/note/${n}`); await ready();
    await b.js("document.querySelectorAll('.pdf-page')[19].scrollIntoView({ block: 'start', behavior: 'instant' })"); await b.sleep(3000);
    ok("page 20 of 40: the full screen button is on screen", (await b.js(where)) === "ok", await b.js(where)); await b.shot(join(OUT, "find-reader-middle.webp"));
    ok("previous, next and bookmark are on screen too", await b.js("[...document.querySelectorAll('.reader-tools .title-side > *')].length >= 3 && [...document.querySelectorAll('.reader-tools .title-side > *')].every((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= 200; })"));
    await b.open(`/read/note/${n}`); await ready(); await b.sleep(1500);
    ok("reopened in the middle", await b.js("scrollY > 2000 && document.body.innerText.includes('You stopped here')"), await b.js("scrollY"));
    ok("reopened in the middle: the full screen button is on screen", (await b.js(where)) === "ok", await b.js(where)); await b.shot(join(OUT, "find-reader-reopened.webp"));
    const pageNow = () => b.js("Number(/(\\d+) of 40/.exec(document.querySelector('.read-place')?.innerText ?? '')?.[1] ?? 1)"), drawn = () => b.until("[...document.querySelectorAll('.pdf-page')].some((p) => { const r = p.getBoundingClientRect(); return r.bottom > 200 && r.top < innerHeight && p.querySelector('canvas'); })", 60000);
    ok("the page in view is drawn", await drawn()); await b.shot(join(OUT, "find-reader-reopened.webp")); const before = await pageNow();
    await b.click('.reader-tools button[aria-label="Full screen"]'); ok("one press from there opens full screen", await b.until("document.fullscreenElement", 5000));
    await b.sleep(2500); ok(`full screen keeps the place (page ${before})`, Math.abs((await pageNow()) - before) <= 1, await pageNow()); await drawn(); await b.shot(join(OUT, "find-reader-full-in.webp"));
    await b.sleep(2000); await b.js("document.fullscreenElement.scrollBy(0, 3000)"); await b.sleep(1500);
    ok("in full screen, further down, the button is still there", (await b.js(where)) === "ok", await b.js(where)); await b.shot(join(OUT, "find-reader-full.webp"));
    await b.click('.reader-tools button[aria-label="Full screen"]'); const inFull = await pageNow(); ok("and it leaves full screen", await b.until("!document.fullscreenElement", 5000)); await b.sleep(2500); ok(`leaving full screen keeps the place (page ${inFull})`, Math.abs((await pageNow()) - inFull) <= 1, await pageNow());
    const Ph = await enter(st, { phone: true }), phone = await screen(Ph, true); await phone.open(`/read/note/${n}`); await phone.until("document.querySelector('.textLayer span')", 60000); await phone.sleep(3000);
    ok("phone: reopened in the middle, the reader controls are under the header", await phone.js("scrollY > 1000 && (() => { const r = document.querySelector('.reader-tools').getBoundingClientRect(); return r.top >= 50 && r.bottom < 200 && r.right <= innerWidth; })()"), await phone.js("JSON.stringify([scrollY, document.querySelector('.reader-tools').getBoundingClientRect()])")); await phone.shot(join(OUT, "find-reader-phone.webp"));
    ok("no script error in the browser", !b.errors.length && !phone.errors.length, b.errors[0] ?? phone.errors[0]);
  },
};

try {
  if (!parts[PART]) throw new Error("say which part: " + Object.keys(parts).join(" "));
  await parts[PART]();
} catch (e) { ok("the run finished", false, e.stack); }
finally {
  for (const b of browsers) await b.close().catch(() => {});
  if (free.length) await svc.from("free_preview").delete().in("item_id", free);
  const ids = async (table) => (topics.length ? ((await svc.from(table).select("id").in("topic_id", topics)).data ?? []).map((x) => x.id) : []);
  const [m, n, c] = [await ids("mcqs"), await ids("notes"), await ids("flashcards")], all = [...m, ...n, ...c], people = users.map((u) => u.id);
  if (people.length) { await svc.from("review_reports").delete().in("reviewer_id", people); for (const t of ["quiz_sessions", "attempts", "note_positions", "topic_progress", "bookmarks", "highlights", "own_notes"]) await svc.from(t).delete().in("student_id", people); }
  if (all.length) { await svc.from("content_edits").delete().in("target_id", all); await svc.from("content_chunks").delete().in("source_id", all); await svc.from("attempts").delete().in("mcq_id", m); await svc.from("mcq_options").delete().in("mcq_id", m); }
  for (const t of ["flashcards", "notes", "mcqs", "topic_progress", "topics"]) if (topics.length) { const e = (await svc.from(t).delete().in(t === "topics" ? "id" : "topic_id", topics)).error; if (e) console.log("kept", t, e.message); }
  for (const u of users) for (const o of (await s3.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, Prefix: `uploads/${u.id}/` }))).Contents ?? []) keys.add(o.Key);
  for (const Key of keys) if (Key) await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key }));
  for (const u of users) await rmUser(u);
}
console.log(BASE); done();

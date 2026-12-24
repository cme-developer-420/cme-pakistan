// Who may publish their own work (24 Dec 2026, needs migration 0024): a superadmin may; an author and a reviewer may not,
// not even with the superadmin's publish form replayed under their own sign-in or straight against the database rules.
//   node scripts/live-own-work.mjs            BASE=https://... checks the live site
// TEST accounts and TEST rows in a hidden TEST topic only, all removed again with their files. Not beside live-roles or 4a.
import { PDFDocument, StandardFonts } from "pdf-lib";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { env } from "./live-env.mjs";
import { BASE, Session, done, mkUser, ok, rmUser, svc, testId } from "./live-lib.mjs";

const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const TABLE = { mcq: "mcqs", note: "notes", card: "flashcards", edit: "content_edits" }, users = [], files = new Set(), batches = []; let topic;
const row = async (kind, id) => (await svc.from(TABLE[kind]).select("*").eq("id", id).single()).data, status = async (kind, id) => (await row(kind, id)).status;
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
async function pdf(pages) { const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica); for (let i = 1; i <= pages; i++) d.addPage([595, 842]).drawText(`TEST own work page ${i}. Placeholder text for an automated proof only, not medical content.`, { x: 40, y: 780, size: 10, font: f }); return new File([await d.save()], "test.pdf", { type: "application/pdf" }); }
const publishForm = (html) => [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => f.includes(">Publish<"));
/** The publish form as the superadmin gets it, sent with the cookies of `s`. */
async function replay(s, form, path) {
  const fd = new FormData(); for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\s*\/?>/g)) fd.append(m[1], (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  for (const to of [path, "/admin"]) { const r = await fetch(BASE + to, { method: "POST", body: fd, headers: { cookie: s.hdr() }, redirect: "manual" }); s.eat(r); await r.arrayBuffer(); }
}
const options = (id) => ["A", "B", "C", "D"].map((label, i) => ({ mcq_id: id, label, text: `TEST ${label}`, is_correct: i === 0, explanation: `TEST why ${label}`, position: i }));

try {
  const [boss, author, reviewer] = await Promise.all([["own-boss", "superadmin"], ["own-author", "author"], ["own-reviewer", "reviewer"]].map(([t, r]) => mkUser(t, r))); users.push(boss, author, reviewer);
  const [B, A, V] = await Promise.all([boss, author, reviewer].map((u) => new Session(u).signIn({ mfa: true })));
  const subject = must(await svc.from("subjects").select("id").eq("title", "Physiology").limit(1).single()).id;
  topic = must(await svc.from("topics").insert({ id: testId(), subject_id: subject, title: "TEST topic own work", position: 992, status: "hidden" }).select("id, subjects(title, modules(title, blocks(title)))").single()); const path = `${topic.subjects.modules.blocks.title} › ${topic.subjects.modules.title} › ${topic.subjects.title} › TEST topic own work`; topic = topic.id;

  // ---- the superadmin writes and publishes, all through the panel ----
  const mcq = { topic: path, stem: "TEST own question", correct: "A", intent: "submit", difficulty: "", source_tag: "" }; for (const l of "ABCD") { mcq[`text_${l}`] = `TEST ${l}`; mcq[`exp_${l}`] = `TEST why ${l}`; }
  const L = "/admin/content/flashcards", card = { topic, kind: "qa", front: "TEST own card", back: "TEST back", source: "", mcq: "", intent: "submit" };
  await B.submit("/admin/content/mcqs/new", 'name="stem"', mcq); await B.submit("/admin/content/notes/new", 'name="kind"', { kind: "master", topic, title: "TEST own notes", file: await pdf(2), intent: "submit" });
  const q = must(await svc.from("mcqs").select("id").eq("topic_id", topic).single()).id, n = must(await svc.from("notes").select("id,r2_key").eq("topic_id", topic).single()); files.add(n.r2_key);
  const c = (await B.submit(`${L}/new`, "Send for checking", { ...card, source: `note:${n.id}` })).loc?.match(/flashcards\/([0-9a-f-]{36})/)?.[1];
  const own = [["mcq", q, "question"], ["note", n.id, "notes"], ["card", c, "flashcard"]];
  for (const [kind, id, name] of own) {
    const before = await row(kind, id), page = await B.get(`/admin/check/${kind}/${id}`);
    ok(`superadmin: own ${name} waits first and has a Publish button`, before.status === "waiting_for_checking" && before.author_id === boss.id && !!publishForm(page.text) && !/someone else has to check/.test(page.text), before.status);
    const r = await B.submit(`/admin/check/${kind}/${id}`, ">Publish<"), after = await row(kind, id);
    ok(`superadmin publishes own ${name}`, after.status === "published" && after.author_id === boss.id && after.reviewer_id === boss.id && !!after.published_at, `${r.status} ${decodeURIComponent(r.loc ?? "").slice(0, 120)}`);
  }
  ok("own question has a public ID; own notes have their AI passages", /^CME-\d+$/.test((await row("mcq", q)).public_id) && (await svc.from("content_chunks").select("id", { count: "exact", head: true }).eq("source_id", n.id)).count === 2);
  ok("the log says who wrote and who published it", (await svc.from("audit_log").select("actor_id,detail").eq("target_id", q).eq("action", "content.published")).data?.some((x) => x.detail.author_id === boss.id && x.detail.reviewer_id === boss.id));

  await B.submit(`/admin/content/mcqs/${q}`, 'name="stem"', { ...mcq, id: q, stem: "TEST own question changed" }); await B.submit(`/admin/content/notes/${n.id}`, 'name="kind"', { kind: "revision", topic, title: "TEST own notes changed" });
  const edits = must(await svc.from("content_edits").select("id,target_id").in("target_id", [q, n.id]).eq("status", "waiting_for_checking"));
  ok("own changes to published content wait too; students keep the old version", edits.length === 2 && (await row("mcq", q)).stem === "TEST own question", edits.length);
  for (const e of edits) await B.submit(`/admin/check/edit/${e.id}`, ">Publish<");
  ok("superadmin publishes own changes", (await row("mcq", q)).stem === "TEST own question changed" && (await row("note", n.id)).kind === "revision" && (await Promise.all(edits.map((e) => status("edit", e.id)))).every((s) => s === "published"));
  ok("the changed notes flag their card", (await row("card", c)).needs_check === true); await B.submit(`${L}/${c}`, "still right"); ok("superadmin confirms own card", (await row("card", c)).needs_check === false);
  for (const [kind, id, name, path] of [["mcq", q, "question", `/admin/content/mcqs/${q}`], ["note", n.id, "notes", `/admin/content/notes/${n.id}`], ["card", c, "flashcard", `${L}/${c}`]]) {
    await B.submit(path, 'value="hide"'); const hidden = await status(kind, id); await B.submit(path, 'value="unhide"'); ok(`own ${name}: hidden and shown again`, hidden === "hidden" && (await status(kind, id)) === "published", hidden);
  }

  // ---- a batch: at least 3 opened first, for everybody ----
  const makeBatch = async (authorId, others = 0) => {
    const batch = must(await svc.from("import_batches").insert({ filename: "test-own-work.csv", uploader_id: authorId }).select("id").single()).id; batches.push(batch);
    const rows = must(await svc.from("mcqs").insert(Array.from({ length: 5 }, (_, i) => ({ topic_id: topic, stem: `TEST batch ${batches.length} question ${i}`, status: "waiting_for_checking", author_id: i < others ? author.id : authorId, import_batch_id: batch }))).select("id,author_id"));
    must(await svc.from("mcq_options").insert(rows.flatMap((x) => options(x.id)))); return { batch, rows };
  };
  const states = async (rows) => (await svc.from("mcqs").select("id,status").in("id", rows.map((x) => x.id))).data, left = async (rows) => (await states(rows)).filter((x) => x.status === "waiting_for_checking").length;
  const b = await makeBatch(boss.id); let r = await B.submit("/admin/check", `value="${b.batch}"`); ok("superadmin, own batch, nothing opened: refused", (await left(b.rows)) === 5 && /at least 3/.test(decodeURIComponent(r.loc ?? "")), decodeURIComponent(r.loc ?? ""));
  for (const x of b.rows.slice(0, 2)) await B.get(`/admin/check/mcq/${x.id}`); r = await B.submit("/admin/check", `value="${b.batch}"`); ok("two opened: still refused", (await left(b.rows)) === 5 && /you opened 2/.test(decodeURIComponent(r.loc ?? "")), decodeURIComponent(r.loc ?? ""));
  await B.get(`/admin/check/mcq/${b.rows[2].id}`); r = await B.submit("/admin/check", `value="${b.batch}"`); ok("three opened: the whole own batch is published", (await states(b.rows)).every((x) => x.status === "published"), r.loc);

  // ---- author and reviewer: never their own ----
  for (const [role, u, s] of [["author", author, A], ["reviewer", reviewer, V]]) {
    const key = n.r2_key, mq = must(await svc.from("mcqs").insert({ topic_id: topic, stem: `TEST ${role} question`, status: "waiting_for_checking", author_id: u.id }).select("id").single()).id; must(await svc.from("mcq_options").insert(options(mq)));
    const nt = must(await svc.from("notes").insert({ topic_id: topic, kind: "master", title: `TEST ${role} notes`, r2_key: key, page_count: 2, text_status: "ready", extracted_text: "TEST", status: "waiting_for_checking", author_id: u.id }).select("id").single()).id;
    const cd = must(await svc.from("flashcards").insert({ topic_id: topic, kind: "qa", front: `TEST ${role} card`, back: "TEST", status: "waiting_for_checking", author_id: u.id }).select("id").single()).id;
    const ed = must(await svc.from("content_edits").insert({ target_kind: "note", target_id: n.id, author_id: u.id, payload: { title: `TEST ${role} title` } }).select("id").single()).id;
    const mine = [["mcq", mq], ["note", nt], ["card", cd], ["edit", ed]], pages = await Promise.all(mine.map(([k, id]) => s.get(`/admin/check/${k}/${id}`)));
    ok(`${role}: no Publish button on own question, notes, flashcard or change`, pages.every((p) => !publishForm(p.text) && (role === "author" ? p.status === 404 : /someone else has to check/.test(p.text))), pages.map((p) => p.status).join(" "));
    for (const [k, id] of mine) { const path = `/admin/check/${k}/${id}`, form = publishForm((await B.get(path)).text); if (!form) throw new Error(`superadmin has no form for ${path}`); await replay(s, form, path); }
    const now = await Promise.all(mine.map(([k, id]) => status(k, id))); ok(`${role}: the superadmin's publish form replayed on all four: nothing published`, now.every((x) => x === "waiting_for_checking"), now.join(" "));
    const db = []; for (const [k, id] of mine) db.push((await svc.from(TABLE[k]).update({ status: "published", reviewer_id: u.id }).eq("id", id)).error?.message ?? "ALLOWED"); ok(`${role}: the database refuses it as well`, db.every((x) => /own content|different reviewer/.test(x)), db.join(" | "));
  }
  const v = await makeBatch(reviewer.id, 1); for (const x of v.rows.slice(0, 2)) await V.get(`/admin/check/mcq/${x.id}`); r = await V.submit("/admin/check", `value="${v.batch}"`); ok("reviewer, two of a batch opened: refused", (await left(v.rows)) === 5 && /at least 3/.test(decodeURIComponent(r.loc ?? "")));
  await V.get(`/admin/check/mcq/${v.rows[2].id}`); r = await V.submit("/admin/check", `value="${v.batch}"`); const s = await states(v.rows);
  ok("three opened: only the question of the other person is published, the reviewer's four are skipped", s.every((x) => (x.status === "published") === (v.rows.find((y) => y.id === x.id).author_id === author.id)) && /skipped=4/.test(r.loc ?? ""), r.loc);
} catch (e) { ok("the run reached its end", false, e.stack); } finally {
  if (topic) {
    const [m, n] = await Promise.all(["mcqs", "notes"].map(async (t) => (await svc.from(t).select(t === "notes" ? "id,r2_key" : "id").eq("topic_id", topic)).data ?? []));
    await svc.from("flashcards").delete().eq("topic_id", topic); await svc.from("content_edits").delete().in("target_id", [...m, ...n].map((x) => x.id)); await svc.from("content_chunks").delete().in("source_id", n.map((x) => x.id));
    await svc.from("notes").delete().eq("topic_id", topic); await svc.from("mcqs").delete().eq("topic_id", topic); for (const b of batches) await svc.from("import_batches").delete().eq("id", b);
    for (const x of n) if (x.r2_key) files.add(x.r2_key); for (const Key of files) await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key }));
    const { error } = await svc.from("topics").delete().eq("id", topic); ok("TEST topic, questions, notes, cards, changes and files removed", !error, error?.message);
  }
  for (const u of users) await rmUser(u);
}
done();

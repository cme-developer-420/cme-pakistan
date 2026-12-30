// Step 4 R2 proof through the real app: upload -> R2 object + row, image-only flagged, notes and topics fully managed from the panel,
// replace deletes old object, remove hides at once, clean-up purges after grace, MCQ image replace. TEST data only.
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import { env } from "./live-env.mjs";
import { indexed, svc, ok, done, markTest, mkUser, rmUser, Session, testId } from "./live-lib.mjs";

const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const exists = async (k) => { try { await s3.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: k })); return true; } catch { return false; } };
async function pdf(pages, withText) {
  const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) { const p = d.addPage([595, 842]); if (withText) p.drawText(`TEST page ${i}. This is placeholder text for an automated storage proof only, not medical content.`, { x: 40, y: 780, size: 10, font: f }); }
  return new File([await d.save()], "test.pdf", { type: "application/pdf" });
}
const png = async (c) => new File([await sharp({ create: { width: 64, height: 64, channels: 3, background: c } }).png().toBuffer()], "t.png", { type: "image/png" });

const users = []; let topicId;
try {
  const author = await mkUser("author", "author"), boss = await mkUser("boss", "superadmin"); users.push(author, boss);
  const A = await new Session(author).signIn({ mfa: true }), B = await new Session(boss).signIn({ mfa: true });
  const home = await B.get("/admin");
  ok("Admin Home shows R2 connected", /File storage \(R2\):<\/b>\s*<span class="status-ok">Connected/.test(home.text.replace(/<!-- -->/g, "")), home.text.match(/File storage \(R2\):[^<]*<span[^>]*>[^<]*/)?.[0]);

  const { data: subj } = await svc.from("subjects").select("id").eq("title", "Physiology").limit(1).single();
  topicId = (await svc.from("topics").insert({ id: testId(), subject_id: subj.id, title: "TEST topic R2 (delete me)", position: 99 }).select("id").single()).data.id;
  const l = (await svc.from("topics").select("subjects(title, modules(title, blocks(title)))").eq("id", topicId).single()).data;
  const label = `${l.subjects.modules.blocks.title} › ${l.subjects.modules.title} › ${l.subjects.title} › TEST topic R2 (delete me)`;

  let r = await A.submit("/admin/content/notes/new", 'name="kind"', { kind: "master", topic: topicId, title: "TEST Master Note", file: await pdf(3, true), intent: "submit" });
  const note = (await svc.from("notes").select("id,r2_key,text_status,page_count,status,extracted_text").eq("title", "TEST Master Note").single()).data;
  ok("text PDF upload: row saved, text extracted, sent for checking", note?.text_status === "ready" && note.page_count === 3 && note.status === "waiting_for_checking" && /TEST page 2/.test(note.extracted_text ?? ""), `${r.status} ${note?.text_status}`);
  ok("uploaded PDF object exists in R2", await exists(note.r2_key), note.r2_key);

  r = await A.submit("/admin/content/notes/new", 'name="kind"', { kind: "master", topic: topicId, title: "TEST image-only note", file: await pdf(2, false), intent: "submit" });
  const img = (await svc.from("notes").select("id,r2_key,text_status,status,text_error").eq("title", "TEST image-only note").single()).data;
  ok("PDF without a text layer is flagged (failed, kept as draft, no OCR)", img?.text_status === "failed" && img.status === "draft" && !!img.text_error, img?.text_error);
  const pg = await A.get(`/admin/content/notes/${img.id}`);
  ok("admin page shows 'Failed, try again' for it", /Failed, try again/.test(pg.text));

  // ---- topics: add, rename, order, hide, delete, all from the panel ----
  const topicRow = async (id) => (await svc.from("topics").select("title,position,status").eq("id", id).maybeSingle()).data, chunks = async () => (await svc.from("content_chunks").select("topic_id,content_version,chunk_text").eq("source_id", note.id)).data;
  const tForm = (title) => `aria-label="Name of ${title}"`;
  await A.submit("/admin/content", 'placeholder="Name of the new topic"', { subject_id: subj.id, title: "TEST topic Second" });
  const two = (await svc.from("topics").select("id,position").eq("title", "TEST topic Second").single()).data; two.id = await markTest(two.id);
  ok("a new topic goes to the end of its subject", two.position > 99, two.position);
  await A.submit("/admin/content", tForm("TEST topic Second"), { title: "TEST topic Renamed", status: "active" }); ok("topic renamed", (await topicRow(two.id)).title === "TEST topic Renamed");
  await A.submit("/admin/content", 'aria-label="Move TEST topic Renamed up"', { dir: "up" });
  ok("topic moved up past its neighbour", (await topicRow(two.id)).position < (await topicRow(topicId)).position, JSON.stringify([await topicRow(two.id), await topicRow(topicId)]));
  await A.submit("/admin/content", tForm("TEST topic Renamed"), { title: "TEST topic Renamed", status: "hidden" }); ok("topic hidden", (await topicRow(two.id)).status === "hidden");
  const board = (await A.get("/admin/content")).text; const line = (id) => board.slice(board.indexOf(`id="topic-${id}"`)).split("</summary>")[0];
  ok("each topic says what it has: notes on their way, or none", /Master Notes: (waiting for checking|draft)/.test(line(topicId)) && /No Revision Notes/.test(line(topicId)) && /No Master Notes/.test(line(two.id)));
  const del = async (id) => A.submit("/admin/content", new RegExp(`<input type="hidden" name="id" value="${id}"[^>]*>(?:<!--[^>]*-->)*<button[^>]*btn-danger`), {});
  r = await del(topicId); ok("a topic with notes in it is not deleted, and the message says what is inside", !!(await topicRow(topicId)) && /This topic still has notes/.test(r.text), r.status);

  // ---- a note: check, publish, change, move, hide, show ----
  ok("before publishing there is nothing for search or the AI", (await chunks()).length === 0);
  r = await A.get(`/admin/check/note/${note.id}`); ok("the author cannot open the checking page", r.status === 404, r.status);
  await B.submit(`/admin/check/note/${note.id}`, ">Publish<", {});
  await indexed(note.id, 3); let live = (await svc.from("notes").select("status,reviewer_id,content_version").eq("id", note.id).single()).data, ch = await chunks();
  ok("a second person publishes; the AI passages follow within seconds", live.status === "published" && live.reviewer_id === boss.id && ch.length === 3, ch.length);
  r = await A.submit(`/admin/content/notes/${note.id}`, 'name="kind"', { kind: "revision", topic: two.id, title: "TEST Master Note v2", file: await pdf(5, true) });
  const now = (await svc.from("notes").select("title,kind,topic_id,r2_key").eq("id", note.id).single()).data, edit = (await svc.from("content_edits").select("id,payload").eq("target_id", note.id).eq("status", "waiting_for_checking").single()).data;
  ok("rename, new kind, move and new PDF of a published note wait for checking; students keep the old one", now.title === "TEST Master Note" && now.kind === "master" && now.topic_id === topicId && !!edit?.payload.r2_key, r.loc);
  r = await B.get(`/admin/check/edit/${edit.id}`); ok("the reviewer sees now and after, with both PDFs", /TEST Master Note v2/.test(r.text) && /TEST topic Renamed/.test(r.text) && (r.text.match(/Open the PDF/g) ?? []).length >= 2);
  await B.submit(`/admin/check/edit/${edit.id}`, ">Publish<", {});
  await indexed(note.id, 5); const moved = (await svc.from("notes").select("title,kind,topic_id,r2_key,page_count,content_version").eq("id", note.id).single()).data; ch = await chunks();
  ok("published: title, kind, topic and PDF changed together", moved.title === "TEST Master Note v2" && moved.kind === "revision" && moved.topic_id === two.id && moved.page_count === 5, JSON.stringify(moved));
  ok("the replaced PDF is deleted from storage", !(await exists(now.r2_key)) && (await exists(moved.r2_key)));
  ok("AI passages follow: new topic, new version, new pages, none of the old ones", ch.length === 5 && ch.every((c) => c.topic_id === two.id && c.content_version === moved.content_version), JSON.stringify(ch.map((c) => c.content_version)));
  const askDb = async () => (await svc.rpc("ai_retrieve", { p_terms: "automated & storage & proof", p_embedding: null, p_topic: null, p_limit: 12 })).data;
  const seen = await askDb(); ok("the topic is hidden, so its published note is out of AI retrieval", Array.isArray(seen) && !seen.some((x) => x.source_id === note.id), JSON.stringify(seen)?.slice(0, 120));
  await A.submit("/admin/content", tForm("TEST topic Renamed"), { title: "TEST topic Renamed", status: "active" });
  ok("topic shown again: the note is findable", (await askDb()).some((x) => x.source_id === note.id));
  await A.submit(`/admin/content/notes/${note.id}`, 'value="hide"', {}); ok("hidden note is out of AI retrieval", !(await askDb()).some((x) => x.source_id === note.id)); ok("hidden note: status and passages gone at once", (await svc.from("notes").select("status").eq("id", note.id).single()).data.status === "hidden" && (await chunks()).length === 0);
  await A.submit(`/admin/content/notes/${note.id}`, 'value="unhide"', {}); ok("shown again: passages are back", await indexed(note.id, 5));
  r = await A.submit(`/admin/content/notes/${note.id}`, 'name="kind"', { kind: "master", topic: two.id, title: "TEST Master Note v2", file: await pdf(2, true) });
  const e2 = (await svc.from("content_edits").select("id,payload").eq("target_id", note.id).eq("status", "waiting_for_checking").single()).data;
  await B.submit(`/admin/check/edit/${e2.id}`, ">Send back<", { note: "TEST not yet" });
  ok("a change that is sent back leaves the note alone and its upload is deleted", (await svc.from("notes").select("kind").eq("id", note.id).single()).data.kind === "revision" && !(await exists(e2.payload.r2_key)));

  r = await A.submit(`/admin/content/notes/${note.id}`, 'value="remove"', {});
  const rem = (await svc.from("notes").select("status,purge_after,r2_key").eq("id", note.id).single()).data;
  ok("remove hides at once and sets a purge date (file kept during grace)", rem.status === "removed" && !!rem.purge_after && new Date(rem.purge_after) > new Date() && (await exists(rem.r2_key)), JSON.stringify({rem, s: r.status, loc: r.loc}));
  await svc.from("notes").update({ purge_after: new Date(Date.now() - 1000).toISOString() }).eq("id", note.id); // simulate grace elapsed (TEST)
  r = await B.submit("/admin", "Run clean-up now", {});
  const pur = (await svc.from("notes").select("purged_at,r2_key,extracted_text").eq("id", note.id).single()).data;
  ok("a deleted note leaves no AI passages", (await chunks()).length === 0);
  ok("clean-up purges after grace: R2 object gone, text cleared, row kept", !!pur.purged_at && pur.r2_key === null && pur.extracted_text === null && !(await exists(rem.r2_key)), r.status);

  const mcqFields = { topic: label, stem: "TEST image mcq", correct: "A", intent: "draft", difficulty: "", source_tag: "", image: await png("#123456") };
  for (const x of ["A", "B", "C", "D"]) { mcqFields[`text_${x}`] = `TEST opt ${x}`; mcqFields[`exp_${x}`] = `TEST why ${x}`; }
  await A.submit("/admin/content/mcqs/new", 'name="stem"', mcqFields);
  const m1 = (await svc.from("mcqs").select("id,image_r2_key").eq("stem", "TEST image mcq").single()).data;
  ok("MCQ picture stored in R2 (compressed)", !!m1?.image_r2_key && (await exists(m1.image_r2_key)), m1?.image_r2_key);
  await A.submit(`/admin/content/mcqs/${m1.id}`, 'name="stem"', { ...mcqFields, image: await png("#654321") });
  const m2 = (await svc.from("mcqs").select("image_r2_key").eq("id", m1.id).single()).data;
  ok("replacing the MCQ picture deletes the old object", m2.image_r2_key && m2.image_r2_key !== m1.image_r2_key && !(await exists(m1.image_r2_key)) && (await exists(m2.image_r2_key)));
  await del(two.id); ok("the topic can be deleted once its note is deleted for good", !(await topicRow(two.id)));
} catch (e) { ok("script ran without exceptions", false, e.stack); }
finally {
  const OWN_TITLES = ["TEST Master Note", "TEST Master Note v2", "TEST image-only note"]; // never the shared TEST seed
  const { r2Del } = { r2Del: async (k) => { const { DeleteObjectCommand } = await import("@aws-sdk/client-s3"); await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: k })); } };
  for (const t of ["notes"]) for (const x of (await svc.from(t).select("id,r2_key").in("title", OWN_TITLES).in("author_id", users.map((u) => u.id))).data ?? []) { if (x.r2_key) await r2Del(x.r2_key); await svc.from("content_edits").delete().eq("target_id", x.id); await svc.from(t).delete().eq("id", x.id); }
  for (const x of (await svc.from("mcqs").select("id,image_r2_key").eq("stem", "TEST image mcq")).data ?? []) { if (x.image_r2_key) await r2Del(x.image_r2_key); await svc.from("mcq_options").delete().eq("mcq_id", x.id); await svc.from("mcqs").delete().eq("id", x.id); }
  if (topicId) await svc.from("topics").delete().eq("id", topicId);
  const own = (await svc.from("content_edits").select("id,payload").in("author_id", users.map((u) => u.id))).data ?? []; // their notes are deleted by now; an edit left behind would keep the account
  for (const x of own) if (x.payload?.r2_key) await r2Del(x.payload.r2_key); await svc.from("content_edits").delete().in("id", own.map((x) => x.id));
  for (const u of users) await rmUser(u);
}
done();

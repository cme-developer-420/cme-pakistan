// Step 4 R2 proof through the real app: upload -> R2 object + row, image-only flagged, chapter ranges,
// replace deletes old object, remove hides at once, clean-up purges after grace, MCQ image replace. TEST data only.
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import { env } from "./live-env.mjs";
import { svc, ok, done, mkUser, rmUser, Session } from "./live-lib.mjs";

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
  topicId = (await svc.from("topics").insert({ subject_id: subj.id, title: "TEST topic R2 (delete me)", position: 99 }).select("id").single()).data.id;
  const l = (await svc.from("topics").select("subjects(title, modules(title, blocks(title)))").eq("id", topicId).single()).data;
  const label = `${l.subjects.modules.blocks.title} › ${l.subjects.modules.title} › ${l.subjects.title} › TEST topic R2 (delete me)`;

  let r = await A.submit("/admin/content/notes/new", 'name="kind"', { kind: "lecture", topic: label, title: "TEST lecture note", file: await pdf(3, true), intent: "submit" });
  const note = (await svc.from("notes").select("id,r2_key,text_status,page_count,status,extracted_text").eq("title", "TEST lecture note").single()).data;
  ok("text PDF upload: row saved, text extracted, sent for checking", note?.text_status === "ready" && note.page_count === 3 && note.status === "waiting_for_checking" && /TEST page 2/.test(note.extracted_text ?? ""), `${r.status} ${note?.text_status}`);
  ok("uploaded PDF object exists in R2", await exists(note.r2_key), note.r2_key);

  r = await A.submit("/admin/content/notes/new", 'name="kind"', { kind: "lecture", topic: label, title: "TEST image-only note", file: await pdf(2, false), intent: "submit" });
  const img = (await svc.from("notes").select("id,r2_key,text_status,status,text_error").eq("title", "TEST image-only note").single()).data;
  ok("PDF without a text layer is flagged (failed, kept as draft, no OCR)", img?.text_status === "failed" && img.status === "draft" && !!img.text_error, img?.text_error);
  const pg = await A.get(`/admin/content/notes/${img.id}`);
  ok("admin page shows 'Failed — try again' for it", /Failed — try again/.test(pg.text));

  r = await A.submit("/admin/content/chapters/new", 'name="tt_label"', { title: "TEST chapter bad range", file: await pdf(4, true), tt_label: label, tt_from: "2", tt_to: "9", intent: "draft" });
  ok("chapter range beyond page count refused", /only 4 pages/.test(r.text) && !(await svc.from("textbook_chapters").select("id").eq("title", "TEST chapter bad range")).data?.length);
  r = await A.submit("/admin/content/chapters/new", 'name="tt_label"', { title: "TEST chapter", file: await pdf(4, true), tt_label: label, tt_from: "2", tt_to: "3", intent: "draft" });
  const ch = (await svc.from("textbook_chapters").select("id,r2_key,page_count").eq("title", "TEST chapter").single()).data;
  const ticks = (await svc.from("chapter_topics").select("topic_id,page_from,page_to").eq("chapter_id", ch.id)).data;
  ok("chapter uploaded once and ticked to topic with page range 2–3", ch.page_count === 4 && ticks?.length === 1 && ticks[0].page_from === 2 && ticks[0].page_to === 3 && (await exists(ch.r2_key)));

  const oldKey = ch.r2_key;
  r = await A.submit(`/admin/content/chapters/${ch.id}`, "Replace file", { file: await pdf(5, true) });
  const ch2 = (await svc.from("textbook_chapters").select("r2_key,page_count").eq("id", ch.id).single()).data;
  ok("replacing a draft file deletes the old R2 object", ch2.r2_key !== oldKey && ch2.page_count === 5 && !(await exists(oldKey)) && (await exists(ch2.r2_key)), JSON.stringify({ch2, oldKey, oldExists: await exists(oldKey)}));

  r = await A.submit(`/admin/content/notes/${note.id}`, 'value="remove"', {});
  const rem = (await svc.from("notes").select("status,purge_after,r2_key").eq("id", note.id).single()).data;
  ok("remove hides at once and sets a purge date (file kept during grace)", rem.status === "removed" && !!rem.purge_after && new Date(rem.purge_after) > new Date() && (await exists(rem.r2_key)), JSON.stringify({rem, s: r.status, loc: r.loc}));
  await svc.from("notes").update({ purge_after: new Date(Date.now() - 1000).toISOString() }).eq("id", note.id); // simulate grace elapsed (TEST)
  r = await B.submit("/admin", "Run clean-up now", {});
  const pur = (await svc.from("notes").select("purged_at,r2_key,extracted_text").eq("id", note.id).single()).data;
  ok("clean-up purges after grace: R2 object gone, text cleared, row kept", !!pur.purged_at && pur.r2_key === null && pur.extracted_text === null && !(await exists(rem.r2_key)), r.status);

  const mcqFields = { topic: label, stem: "TEST image mcq", correct: "A", intent: "draft", difficulty: "", source_tag: "", image: await png("#123456") };
  for (const x of ["A", "B", "C", "D"]) { mcqFields[`text_${x}`] = `TEST opt ${x}`; mcqFields[`exp_${x}`] = `TEST why ${x}`; }
  await A.submit("/admin/content/mcqs/new", 'name="stem"', mcqFields);
  const m1 = (await svc.from("mcqs").select("id,image_r2_key").eq("stem", "TEST image mcq").single()).data;
  ok("MCQ picture stored in R2 (compressed)", !!m1?.image_r2_key && (await exists(m1.image_r2_key)), m1?.image_r2_key);
  await A.submit(`/admin/content/mcqs/${m1.id}`, 'name="stem"', { ...mcqFields, image: await png("#654321") });
  const m2 = (await svc.from("mcqs").select("image_r2_key").eq("id", m1.id).single()).data;
  ok("replacing the MCQ picture deletes the old object", m2.image_r2_key && m2.image_r2_key !== m1.image_r2_key && !(await exists(m1.image_r2_key)) && (await exists(m2.image_r2_key)));
} catch (e) { ok("script ran without exceptions", false, e.stack); }
finally {
  const OWN_TITLES = ["TEST lecture note", "TEST image-only note", "TEST chapter bad range", "TEST chapter"]; // never the shared TEST seed
  const { r2Del } = { r2Del: async (k) => { const { DeleteObjectCommand } = await import("@aws-sdk/client-s3"); await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: k })); } };
  for (const t of ["notes", "textbook_chapters"]) for (const x of (await svc.from(t).select("id,r2_key").in("title", OWN_TITLES)).data ?? []) { if (x.r2_key) await r2Del(x.r2_key); if (t === "textbook_chapters") await svc.from("chapter_topics").delete().eq("chapter_id", x.id); await svc.from("content_edits").delete().eq("target_id", x.id); await svc.from(t).delete().eq("id", x.id); }
  for (const x of (await svc.from("mcqs").select("id,image_r2_key").like("stem", "TEST image%")).data ?? []) { if (x.image_r2_key) await r2Del(x.image_r2_key); await svc.from("mcq_options").delete().eq("mcq_id", x.id); await svc.from("mcqs").delete().eq("id", x.id); }
  if (topicId) await svc.from("topics").delete().eq("id", topicId);
  for (const u of users) await rmUser(u);
}
done();

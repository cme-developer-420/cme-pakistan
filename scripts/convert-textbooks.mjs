// One-off, after migration 0021 (23 Dec 2026): every topic a textbook chapter was ticked to gets its own Master Note
// holding only its page range. The chapter row, its page ranges and its original file stay (hidden). Safe to run again.
//   node scripts/convert-textbooks.mjs          shows what would happen
//   node scripts/convert-textbooks.mjs --go     does it
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PDFDocument } from "pdf-lib";
import { env } from "./live-env.mjs";

for (const [k, v] of Object.entries(env)) process.env[k] ??= v;
const root = pathToFileURL(process.cwd() + "/").href;
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, n) { return s.startsWith("@/") ? { url: ${JSON.stringify(root)} + s.slice(2) + ".ts", shortCircuit: true } : n(s, c); }`));
const { readPdf } = await import(root + "lib/pdf.ts"), { indexSource } = await import(root + "lib/ai/chunks.ts"), { createAdminClient } = await import(root + "lib/supabase/admin.ts");
const db = createAdminClient(), go = process.argv.includes("--go");
const need = ({ data, error, count }) => { if (error) throw new Error(error.message); return data ?? count; };
const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });

const chapters = need(await db.from("textbook_chapters").select("id, title, status, r2_key, author_id, reviewer_id, chapter_topics(topic_id, page_from, page_to, topics(title))").is("purged_at", null));
for (const [t, q] of [["highlights", (x) => x.not("chapter_id", "is", null)], ["bookmarks", (x) => x.eq("target_type", "chapter")]]) {
  const n = need(await q(db.from(t).select("id", { count: "exact", head: true })));
  if (n) { console.log(`STOP: ${n} ${t} belong to textbook chapters and need a decision first.`); process.exit(1); }
}
for (const c of chapters) {
  console.log(`\nChapter "${c.title}" (${c.id}), ${c.status}, ${c.chapter_topics.length} topics`);
  const src = await PDFDocument.load(await (await s3.send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: c.r2_key }))).Body.transformToByteArray(), { ignoreEncryption: true });
  for (const t of c.chapter_topics) {
    const key = `notes/${c.id}-${t.topic_id}.pdf`, was = need(await db.from("notes").select("id").eq("r2_key", key).maybeSingle());
    if (was) { console.log(`  ${t.topics.title}: already Master Note ${was.id}`); continue; }
    const out = await PDFDocument.create(), idx = Array.from({ length: t.page_to - t.page_from + 1 }, (_, i) => t.page_from - 1 + i);
    (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
    const bytes = await out.save(), info = await readPdf(bytes);
    console.log(`  ${t.topics.title}: pages ${t.page_from} to ${t.page_to} become a ${info.pageCount}-page Master Note, text ${info.ok ? "ready" : "failed"}`);
    if (!go) continue;
    await s3.send(new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, Body: bytes, ContentType: "application/pdf" }));
    const live = c.status === "published" && info.ok;
    const n = need(await db.from("notes").insert({ kind: "master", title: (/^TEST/.test(c.title) ? `TEST Master Notes from the chapter, pages ${t.page_from} to ${t.page_to}` : `${c.title}, pages ${t.page_from} to ${t.page_to}`).slice(0, 200), topic_id: t.topic_id, r2_key: key, page_count: info.pageCount, extracted_text: info.ok ? info.text : null, text_status: info.ok ? "ready" : "failed", text_error: info.error ?? null, author_id: c.author_id, status: live ? "waiting_for_checking" : "draft" }).select("id").single());
    if (live) need(await db.from("notes").update({ status: "published", reviewer_id: c.reviewer_id }).eq("id", n.id)); // checked before, by the same two people
    need(await db.from("audit_log").insert({ actor_id: null, action: "note.from_textbook", target_type: "notes", target_id: n.id, detail: { chapter: c.id, chapter_title: c.title, topic_id: t.topic_id, page_from: t.page_from, page_to: t.page_to } }));
    console.log(`     -> ${n.id}, ${live ? "published" : "draft"}, ${await indexSource(n.id)} AI passages`);
  }
  if (go && c.status === "published") { need(await db.from("textbook_chapters").update({ status: "hidden" }).eq("id", c.id)); console.log("  chapter hidden; its row, page ranges and file are kept"); }
}
// The TEST notes carried the old kind in their own title. Only titles that start with TEST are touched; real titles are never changed.
for (const n of need(await db.from("notes").select("id, title").like("title", "TEST%"))) { const to = n.title.replace(/^TEST Lecture notes/, "TEST Master Notes").replace(/^TEST Revision notes/, "TEST Revision Notes"); if (to !== n.title) { console.log(`"${n.title}" -> "${to}"`); if (go) need(await db.from("notes").update({ title: to }).eq("id", n.id)); } }
// The passages of every note, rebuilt for the new kinds (0021 cleared nothing of them, this only fills what is missing).
if (go) for (const n of need(await db.from("notes").select("id").eq("status", "published"))) { const k = need(await db.from("content_chunks").select("id", { count: "exact", head: true }).eq("source_id", n.id)); if (!k) console.log(`indexed ${n.id}: ${await indexSource(n.id)}`); }

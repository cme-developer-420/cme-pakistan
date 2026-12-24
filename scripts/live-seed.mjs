// Seeds a clearly labelled TEST dataset for live checks + design screenshots. `node scripts/live-seed.mjs down` removes it.
// Not medical content: every stem/option/note says TEST placeholder.
import { PDFDocument, StandardFonts } from "pdf-lib";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { env } from "./live-env.mjs";
import { svc, PASS, lockUser } from "./live-lib.mjs";
import { SEED_MOCK, SEED_TOPICS } from "../lib/student/test-content.ts";

const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const B = env.R2_BUCKET;
export const SEED = { free: "cme.seed.free@gmail.com", monthly: "cme.seed.monthly@gmail.com", yearly: "cme.seed.yearly@gmail.com", author: "cme.seed.author@gmail.com", reviewer: "cme.seed.reviewer@gmail.com", admin: "cme.seed.admin@gmail.com" };

async function seedUsers() {
  const out = []; for (let page = 1; ; page++) { const { data } = await svc.auth.admin.listUsers({ page, perPage: 1000 }); out.push(...data.users); if (data.users.length < 1000) break; }
  return out.filter((u) => Object.values(SEED).includes(u.email));
}
async function user(email, name, role = "student") {
  const ex = (await seedUsers()).find((u) => u.email === email);
  if (ex) { await svc.from("profiles").update({ role }).eq("id", ex.id); if (role !== "student") await lockUser(ex.id); return ex.id; }
  const { data, error } = await svc.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: { name, whatsapp: "03001234567", college: "TEST College", university: "Khyber Medical University", year: "1st Year" } });
  if (error) throw error;
  if (role !== "student") { await svc.from("profiles").update({ role }).eq("id", data.user.id); await lockUser(data.user.id); } // the team ones only stand as author and reviewer, nobody signs in as them
  return data.user.id;
}
async function pdf(title, pages) {
  const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica); const fb = await d.embedFont(StandardFonts.HelveticaBold);
  for (let i = 1; i <= pages; i++) {
    const p = d.addPage([595, 842]);
    p.drawText(`${title} — page ${i}`, { x: 50, y: 780, size: 16, font: fb });
    for (let l = 0; l < 14; l++) p.drawText(`TEST placeholder line ${l + 1}. This file only exists to test the CME website; it is not teaching content.`, { x: 50, y: 740 - l * 22, size: 10, font: f });
  }
  return d.save();
}

async function up() {
  const author = await user(SEED.author, "TEST Seed Author", "author"), reviewer = await user(SEED.reviewer, "TEST Seed Reviewer", "reviewer");
  await user(SEED.admin, "TEST Seed Superadmin", "superadmin");
  const free = await user(SEED.free, "TEST Free Student"), monthly = await user(SEED.monthly, "TEST Monthly Student"), yearly = await user(SEED.yearly, "TEST Yearly Student");
  const sub = async (id, plan, days) => { if (!(await svc.from("subscriptions").select("id").eq("student_id", id).maybeSingle()).data) await svc.from("subscriptions").insert({ student_id: id, plan, ends_at: new Date(Date.now() + days * 864e5).toISOString(), reason: "TEST seed" }); };
  await sub(monthly, "monthly", 30); await sub(yearly, "yearly", 365);

  const subj = async (block, module, title) => (await svc.from("subjects").select("id, modules!inner(title, blocks!inner(title))").eq("title", title).eq("modules.title", module).eq("modules.blocks.title", block).single()).data.id;
  const { data: mods } = await svc.from("modules").select("title, blocks(title)"); console.log("modules:", mods.map((m) => `${m.blocks.title}/${m.title}`).join(", "));
  const m0 = mods[0], m2 = mods.find((m) => m.blocks.title !== m0.blocks.title);
  const topics = [];
  for (const [blk, mod, sub_, t, pos] of [[m0.blocks.title, m0.title, "Physiology", "TEST Topic One", 1], [m0.blocks.title, m0.title, "Physiology", "TEST Topic Two", 2], [m0.blocks.title, m0.title, "Anatomy", "TEST Topic Three", 1], [m2.blocks.title, m2.title, "Biochemistry", "TEST Topic Four", 1]]) {
    const sid = await subj(blk, mod, sub_);
    const ex = (await svc.from("topics").select("id").eq("subject_id", sid).eq("title", t).maybeSingle()).data;
    topics.push(ex?.id ?? (await svc.from("topics").insert({ id: SEED_TOPICS[topics.length], subject_id: sid, title: t, position: pos }).select("id").single()).data.id);
  }
  if ((await svc.from("mcqs").select("id").like("stem", "TEST seed%")).data.length) { console.log("already seeded"); return; }
  const per = [8, 4, 3, 3]; const mcqIds = [];
  for (let ti = 0; ti < 4; ti++) for (let q = 1; q <= per[ti]; q++) {
    const { data: m, error } = await svc.from("mcqs").insert({ topic_id: topics[ti], stem: `TEST seed question ${ti + 1}.${q} — placeholder stem used only to test the website.`, author_id: author, status: "waiting_for_checking" }).select("id").single();
    if (error) throw error;
    const correct = "ABCD"[(q + ti) % 4];
    await svc.from("mcq_options").insert("ABCD".split("").map((L, i) => ({ mcq_id: m.id, label: L, text: `TEST option ${L}`, is_correct: L === correct, explanation: L === correct ? `TEST: ${L} is the keyed answer for this placeholder.` : `TEST: ${L} is not the keyed answer for this placeholder.`, position: i })));
    const r = await svc.from("mcqs").update({ status: "published", reviewer_id: reviewer }).eq("id", m.id); if (r.error) throw r.error;
    mcqIds.push(m.id);
  }
  const notes = [];
  for (const [ti, kind, title, pages] of [[0, "master", "TEST Master Notes — Topic One", 3], [1, "master", "TEST Master Notes — Topic Two", 2], [2, "master", "TEST Master Notes — Topic Three", 2], [0, "revision", "TEST Revision Notes — Topic One", 1]]) {
    const { data: n } = await svc.from("notes").insert({ kind, title, topic_id: topics[ti], r2_key: "pending", text_status: "ready", extracted_text: `${title} TEST placeholder text`, page_count: pages, author_id: author, status: "waiting_for_checking" }).select("id").single();
    const key = `notes/${n.id}.pdf`; await s3.send(new PutObjectCommand({ Bucket: B, Key: key, Body: await pdf(title, pages), ContentType: "application/pdf" }));
    await svc.from("notes").update({ r2_key: key }).eq("id", n.id);
    const r = await svc.from("notes").update({ status: "published", reviewer_id: reviewer }).eq("id", n.id); if (r.error) throw r.error;
    notes.push(n.id);
  }
  let r = await svc.rpc("set_free_preview", { mcq_ids: mcqIds.slice(0, 10), note_ids: [notes[0], notes[1]] });
  if (r.error) { // before migration 0013: same effect row by row
    console.log("set_free_preview:", r.error.message, "-> seeding free preview directly");
    await svc.from("free_preview").delete().neq("position", -1);
    await svc.from("free_preview").insert([...mcqIds.slice(0, 10).map((id, i) => ({ kind: "mcq", item_id: id, position: i + 1 })), { kind: "note", item_id: notes[0], position: 1 }, { kind: "note", item_id: notes[1], position: 2 }]);
    await svc.from("mcqs").update({ plan_tag: "free_preview" }).in("id", mcqIds.slice(0, 10));
    await svc.from("notes").update({ plan_tag: "free_preview" }).in("id", [notes[0], notes[1]]);
  }
  const { data: mock } = await svc.from("mock_exams").insert({ id: SEED_MOCK, title: "TEST Mock — Block A", question_count: 5, time_limit_minutes: 3, scope: { test: true }, author_id: author, status: "waiting_for_checking" }).select("id").single();
  await svc.from("mock_exam_questions").insert(mcqIds.slice(0, 5).map((id, i) => ({ mock_id: mock.id, mcq_id: id, position: i + 1 })));
  r = await svc.from("mock_exams").update({ status: "published", reviewer_id: reviewer }).eq("id", mock.id); if (r.error) throw r.error;
  console.log(`seeded: 4 topics, ${mcqIds.length} MCQs, ${notes.length} notes, 1 mock; free preview = 10 MCQs + 2 notes`);
}

async function down() {
  const del = (k) => s3.send(new DeleteObjectCommand({ Bucket: B, Key: k })).catch(() => {});
  const users = await seedUsers();
  const uids = users.map((u) => u.id);
  for (const t of ["attempts", "quiz_sessions", "mock_sessions", "bookmarks", "topic_progress", "daily_activity", "devices", "mcq_reports", "subscriptions", "highlights"]) await svc.from(t).delete().in("student_id", uids).then(() => {}, () => {});
  for (const m of (await svc.from("mock_exams").select("id").eq("id", SEED_MOCK)).data ?? []) { await svc.from("mock_sessions").delete().eq("mock_id", m.id); await svc.from("mock_exam_questions").delete().eq("mock_id", m.id); await svc.from("mock_exams").delete().eq("id", m.id); }
  const seeded = [...((await svc.from("mcqs").select("id").like("stem", "TEST seed%")).data ?? []), ...((await svc.from("notes").select("id").in("topic_id", SEED_TOPICS)).data ?? [])].map((x) => x.id);
  await svc.from("free_preview").delete().in("item_id", seeded); // never what the team chose
  for (const t of ["notes", "textbook_chapters"]) for (const x of (await svc.from(t).select("id,r2_key").in(...(t === "notes" ? ["topic_id", SEED_TOPICS] : ["author_id", uids]))).data ?? []) { if (x.r2_key) await del(x.r2_key); await svc.from("chapter_topics").delete().eq("chapter_id", x.id); await svc.from("content_edits").delete().eq("target_id", x.id); await svc.from(t).delete().eq("id", x.id); }
  for (const x of (await svc.from("mcqs").select("id").like("stem", "TEST seed%")).data ?? []) { await svc.from("attempts").delete().eq("mcq_id", x.id); await svc.from("bookmarks").delete().eq("target_id", x.id); await svc.from("mcq_reports").delete().eq("mcq_id", x.id); await svc.from("mcq_options").delete().eq("mcq_id", x.id); const r = await svc.from("mcqs").delete().eq("id", x.id); if (r.error) console.log("mcq delete:", r.error.message); }
  for (const x of (await svc.from("topics").select("id").in("id", SEED_TOPICS)).data ?? []) { await svc.from("topic_progress").delete().eq("topic_id", x.id); const r = await svc.from("topics").delete().eq("id", x.id); if (r.error) console.log("topic delete:", r.error.message); }
  for (const u of users) { const r = await svc.auth.admin.deleteUser(u.id); if (r.error) console.log("user kept:", r.error.message); }
  console.log("TEST seed removed");
}
if (process.argv[1].endsWith("live-seed.mjs")) await (process.argv[2] === "down" ? down() : up());

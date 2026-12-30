// Live proof: big PDFs in the admin area, the confirm boxes, the report button, and "Explain my mistake" on a topic without notes.
//   node scripts/live-upload.mjs files | ask | explain        BASE=https://... checks the live site. They may run beside each other.
// TEST accounts, one TEST topic each, all removed again.
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { env } from "./live-env.mjs";
import { Session, done, indexed, mkUser, ok, openBrowser, rmUser, svc, testId } from "./live-lib.mjs";

const part = process.argv[2] ?? "files", OUT = join("docs", "upload-2026-12-30"), users = [], topic = testId(), tmp = mkdtempSync(join(tmpdir(), "cme-up-")); mkdirSync(OUT, { recursive: true });
const Bucket = env.R2_BUCKET, r2 = new S3Client({ region: "auto", maxAttempts: 8, endpoint: env.R2_ENDPOINT, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; }, has = (Key) => r2.send(new HeadObjectCommand({ Bucket, Key })).then((x) => x.ContentLength, () => 0), whole = async (Key, size) => { const n = await has(Key); return n >= size * 0.99 && n === Number(/-p(\d+)\.pdf$/.exec(Key)?.[1]); }, ls = async (Prefix) => ((await r2.send(new ListObjectsV2Command({ Bucket, Prefix }))).Contents ?? []).map((o) => o.Key);
/** A PDF over 2 MB (it goes up in parts): a text page and a picture, or the picture only. */
async function pdf(name, words, pages = 2) {
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), img = await d.embedPng(await sharp(randomBytes(950 * 950 * 3), { raw: { width: 950, height: 950, channels: 3 } }).png().toBuffer());
  for (let i = 0; i < pages; i++) { const p = d.addPage([595, 842]); if (words) p.drawText(`${words} page ${i + 1}. It only exists to test the CME website, it is not teaching.`, { x: 40, y: 780, size: 11, font: f }); if (!i) p.drawImage(img, { x: 40, y: 300, width: 400, height: 400 }); }
  const path = join(tmp, name), bytes = Buffer.from(await d.save()); writeFileSync(path, bytes); return { path, size: bytes.length };
}
let b;
try {
  const subject = must(await svc.from("subjects").select("id").eq("title", "Physiology").limit(1).single()).id; must(await svc.from("topics").insert({ id: topic, subject_id: subject, title: `TEST topic upload ${part}`, position: 993, status: part === "explain" ? "active" : "hidden" }).select("id"));
  const boss = await mkUser(`up-${part}`, "superadmin"); users.push(boss); const row = async (id) => (await svc.from("notes").select("*").eq("id", id).maybeSingle()).data;
  b = await openBrowser(); const { js, until, sleep } = b, strip = () => js("document.querySelector('.sending')?.innerText ?? ''"), errorsOk = () => ok("no script error in the browser, no native pop-up", !b.errors.length && !b.dialogs.filter((d) => d !== "beforeunload").length, b.errors[0] ?? b.dialogs.join());

  if (part === "files") {
    await b.as(await new Session(boss).signIn({ mfa: true }));
    const [one, two, three, bad] = [await pdf("one.pdf", "TEST first file"), await pdf("two.pdf", "TEST second file", 3), await pdf("three.pdf", "TEST third file", 4), await pdf("bad.pdf", "")], ready = async (id, good, ms = 180000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(700)) { const r = await row(id); if (good(r)) return r; } return row(id); };
    await b.open(`/admin/content/notes/new?topic=${topic}&kind=master`); await b.file('input[name="file"]', one.path); ok("choosing the file starts sending it, with the size that has gone", await until("/Sending one.pdf: \\d+% \\(\\d+\\.\\d of \\d+\\.\\d MB\\)|one.pdf has arrived/.test(document.querySelector('main').innerText)", 15000)); await b.shot(join(OUT, "form-sending.webp"));
    await b.fill('[name="title"]', "TEST upload note"); await until("[...document.querySelectorAll('main button')].some((x) => x.innerText.trim().startsWith('Send for checking') && !x.disabled)"); let t = Date.now(); await b.press("Send for checking"); ok("the note page is there without waiting for the file", await until("/notes\\/[0-9a-f-]{36}$/.test(location.pathname)", 30000), `${Date.now() - t} ms after the click`); const id = await js("location.pathname.split('/').pop()");
    await sleep(500); const line = await strip(); console.log(`      strip: ${line.replace(/\s+/g, " ")}`); await b.shot(join(OUT, "note-sending.webp"));
    await js("[...document.querySelectorAll('a[href=\"/admin/content/flashcards\"]')].find((x) => x.getClientRects().length).click()"); ok("another page opens meanwhile", await until("location.pathname === '/admin/content/flashcards'", 20000));
    let r = await ready(id, (x) => x.text_status !== "preparing"); ok("ready by itself: stored whole, text read, sent for checking", r.text_status === "ready" && r.page_count === 2 && r.status === "waiting_for_checking" && /TEST first file page 2/.test(r.extracted_text) && (await whole(r.r2_key, one.size)), `${Date.now() - t} ms, ${r.status}`); await until("!document.querySelector('.sending')", 20000); ok("the strip goes when it is done", !(await strip()));
    await sleep(2500); ok("the parts of the upload are gone", !(await ls(`uploads/${boss.id}/`)).length); console.log("      server work:", JSON.stringify(must(await svc.from("ops_log").select("detail").eq("kind", "note_file").order("id", { ascending: false }).limit(1).single()).detail.ms));
    // published: AI passages in the background, a new PDF waits as a change
    await b.open(`/admin/check/note/${id}`); await b.press("Publish"); await until("location.search.includes('published')", 30000); ok("published, AI passages follow", (await row(id)).status === "published" && await indexed(id, 2));
    const send = async (file, button) => { await b.open(`/admin/content/notes/${id}`); await b.file('input[name="file"]', file.path); await sleep(300); await b.press(button); await until("location.search.includes('saved=')", 40000); };
    await send(two, "Send the change for checking"); const edit = async () => (await svc.from("content_edits").select("*").eq("target_id", id).order("created_at", { ascending: false }).limit(1).single()).data; let e = await edit(); const early = !e.payload.r2_key; if (early) { await sleep(300); ok("a new PDF of a published note says it is still being sent or read", /still being sent or read/.test(await b.text())); }
    for (let i = 0; i < 200 && !(e = await edit()).payload.r2_key; i++) await sleep(700); ok("then it waits for checking, students keep the old file", e.status === "waiting_for_checking" && e.payload.page_count === 3 && !e.payload.file && (await row(id)).r2_key === r.r2_key);
    await b.open(`/admin/check/edit/${e.id}`); await b.press("Publish"); await until("location.search.includes('published')", 30000); const was = r.r2_key; r = await row(id); ok("published: the new file counts, the old one is gone", r.page_count === 3 && (await whole(r.r2_key, two.size)) && !(await has(was)) && await indexed(id, 3));
    await send(bad, "Send the change for checking"); for (let i = 0; i < 200 && (e = await edit()).status === "waiting_for_checking"; i++) await sleep(700); await b.open(`/admin/content/notes/${id}`); ok("a PDF without text comes back with the reason, nothing changed for students", e.status === "sent_back" && /no usable text/.test(await b.text()) && (await row(id)).page_count === 3);
    // a draft: replaced, then spoiled
    await svc.from("notes").update({ status: "draft" }).eq("id", id); await send(three, "Save changes"); r = await ready(id, (x) => x.page_count === 4); ok("draft: replaced in place", r.page_count === 4 && r.text_status === "ready" && (await whole(r.r2_key, three.size))); await until("!document.querySelector('.sending')", 20000);
    await send(bad, "Save changes"); r = await ready(id, (x) => x.text_status !== "preparing" && x.text_error); ok("draft: a bad PDF is not used, the reason is shown", r.page_count === 4 && r.text_status === "ready" && /not used/.test(r.text_error), r.text_error);
    errorsOk();
  }

  if (part === "ask") {
    const pub = { topic_id: topic, author_id: boss.id, reviewer_id: boss.id, status: "published" }, [m, c] = [must(await svc.from("mcqs").insert({ topic_id: topic, stem: "TEST question to hide and remove", author_id: boss.id }).select("id").single()).id, must(await svc.from("flashcards").insert({ topic_id: topic, kind: "qa", front: "TEST card to hide and remove", back: "TEST", author_id: boss.id }).select("id").single()).id];
    must(await svc.from("mcq_options").insert("ABCD".split("").map((l, i) => ({ mcq_id: m, label: l, text: `TEST ${l}`, explanation: `TEST why ${l}`, is_correct: !i, position: i }))).select("id"));
    const n = must(await svc.from("notes").insert({ topic_id: topic, kind: "master", title: "TEST notes to hide and remove", r2_key: `notes/none-${topic}.pdf`, page_count: 1, text_status: "ready", extracted_text: "TEST", author_id: boss.id }).select("id").single()).id;
    const items = [["mcqs", m, "/admin/content/mcqs/", "Remove"], ["flashcards", c, "/admin/content/flashcards/", "Remove"], ["notes", n, "/admin/content/notes/", "Delete"]]; for (const [t, id] of items) { must(await svc.from(t).update({ status: "waiting_for_checking" }).eq("id", id).select("id")); must(await svc.from(t).update({ status: "published", reviewer_id: pub.reviewer_id }).eq("id", id).select("id")); }
    for (const [who, w, h, phone] of [["desk", 1440, 900, false], ["phone", 390, 844, true]]) {
      await b.size(w, h, phone); await b.as(await new Session(boss).signIn({ mfa: true, phone })); const box = () => js("(() => { const d = document.querySelector('dialog.ask[open]'); if (!d) return null; const r = d.getBoundingClientRect(); return { t: d.innerText.replace(/\\s+/g, ' '), in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, buttons: [...d.querySelectorAll('button')].map((x) => x.innerText.trim()).join('/') }; })()"), status = async (t, id) => (await svc.from(t).select("status").eq("id", id).single()).data.status, press = (t) => b.press(t, "dialog.ask[open]");
      const becomes = async (t, id, want) => { for (let i = 0; i < 30; i++) { if ((await status(t, id)) === want) return true; await sleep(300); } return false; };
      for (const [t, id, path, gone] of items) {
        await b.open(path + id); await b.press("Hide from students"); await sleep(500); let d = await box(); ok(`${who} ${t}: Hide asks in a box of the site and names what is hidden`, d?.in && /TEST .*to hide and remove/.test(d.t) && /hidden from students/.test(d.t) && d.buttons === "Cancel/Hide", d?.t); if (t === "mcqs") await b.shot(join(OUT, `${who}-hide.webp`));
        await press("Cancel"); await sleep(700); ok(`${who} ${t}: Cancel changes nothing`, !(await box()) && (await status(t, id)) === "published"); await b.press("Hide from students"); await sleep(400); await press("Hide"); ok(`${who} ${t}: Hide hides`, await becomes(t, id, "hidden"));
        await b.open(path + id); await b.press(gone); await sleep(500); d = await box(); ok(`${who} ${t}: ${gone} says what goes and how to get it back`, d?.in && /TEST .*to hide and remove/.test(d.t) && /for a few days/.test(d.t) && d.buttons === `Cancel/${gone}`, d?.t); if (t !== "flashcards") await b.shot(join(OUT, `${who}-remove-${t}.webp`));
        await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(400); ok(`${who} ${t}: Escape means no`, !(await box()) && (await status(t, id)) === "hidden"); await b.press(gone); await sleep(400); await press(gone); ok(`${who} ${t}: ${gone} removes`, await becomes(t, id, "removed"));
        must(await svc.from(t).update({ status: "draft" }).eq("id", id).select("id")); must(await svc.from(t).update({ status: "waiting_for_checking" }).eq("id", id).select("id")); must(await svc.from(t).update({ status: "published", reviewer_id: boss.id }).eq("id", id).select("id"));
      }
    }
    errorsOk();
  }

  if (part === "explain") { // a real question of the team, with its own words, on a topic without notes
    const src = must(await svc.from("mcqs").select("stem, mcq_options(label,text,explanation,is_correct,position)").eq("status", "published").not("stem", "ilike", "TEST%").limit(1))[0], m = must(await svc.from("mcqs").insert({ topic_id: topic, stem: src.stem, author_id: boss.id }).select("id").single()).id, chosen = src.mcq_options.find((o) => !o.is_correct);
    must(await svc.from("mcq_options").insert(src.mcq_options.map((o) => ({ ...o, mcq_id: m }))).select("id")); must(await svc.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", m).select("id")); must(await svc.from("mcqs").update({ status: "published", reviewer_id: boss.id }).eq("id", m).select("id"));
    for (const [who, w, h, phone] of [["desk", 1440, 900, false], ["phone", 390, 844, true]]) {
      const u = await mkUser(`up-${who}`); users.push(u); must(await svc.from("subscriptions").insert({ student_id: u.id, plan: "monthly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "live-upload" }).select("id")); await b.size(w, h, phone); await b.as(await new Session(u).signIn({ phone }));
      await b.open(`/qbank/start?topic=${topic}&mode=practice`); await until("document.querySelector('.runner .opts')", 40000); const at = await js("(() => { const x = [...document.querySelectorAll('.q-meta button')]; return { bare: x.filter((e) => e.querySelector('svg') && !e.innerText.trim()).map((e) => e.title), named: x.filter((e) => e.innerText.trim()).map((e) => e.innerText.trim()), wide: document.documentElement.scrollWidth <= innerWidth }; })()"); ok(`${who}: above the question the report button has its name, no bare warning sign`, at.named.includes("Report a problem") && !at.bare.some((t) => /report/i.test(t)) && at.wide, JSON.stringify(at)); await b.shot(join(OUT, `${who}-practice.webp`));
      await b.press("Report a problem"); ok(`${who}: it opens the report form`, await until("document.querySelector('form.report textarea')", 5000));
      await b.open(`/qbank/start?topic=${topic}&mode=tutor`); await until("document.querySelector('.runner .opts .opt')", 40000); await sleep(500); await js(`[...document.querySelectorAll('.runner .opt')].find((x) => x.innerText.includes(${JSON.stringify(chosen.text.slice(0, 40))})).click()`); await until("document.querySelector('.explain-btn')", 20000); await sleep(1200); await js("document.querySelector('.explain-btn').scrollIntoView({ block: 'center', behavior: 'instant' })"); await sleep(400); await b.click(".explain-btn");
      const got = await until("document.querySelector('.tutor-panel .bubble-a:not(.bubble-err)')?.innerText.trim().length > 60 || document.querySelector('.tutor-panel .bubble-err')", 60000); await sleep(800); const text = (await js("[...document.querySelectorAll('.tutor-panel .bubble-a')].map((x) => x.innerText).join(' ')")).replace(/\s+/g, " "); ok(`${who}: Explain my mistake answers from the question's own explanations, with no notes on the topic`, got && !/Not in CME material|not in the CME material/i.test(text) && /MCQ CME-\d+ explanations/.test(await js("document.querySelector('.tutor-panel').innerText")), text.slice(0, 150)); await b.shot(join(OUT, `${who}-explain.webp`));
    }
    errorsOk();
  }
} finally {
  await b?.close(); const n = (await svc.from("notes").select("id,r2_key").eq("topic_id", topic)).data ?? [], m = (await svc.from("mcqs").select("id").eq("topic_id", topic)).data ?? [], ids = [...n, ...m].map((x) => x.id), us = users.map((u) => u.id);
  const edits = (await svc.from("content_edits").select("payload").in("target_id", ids)).data ?? []; for (const Key of new Set([...n.map((x) => x.r2_key), ...edits.map((x) => x.payload.r2_key), ...(await Promise.all([...us.map((x) => ls(`uploads/${x}/`)), ...n.map((x) => ls(`notes/${x.id}`))])).flat()])) if (Key) await r2.send(new DeleteObjectCommand({ Bucket, Key }));
  for (const [t, col, list] of [["content_edits", "target_id", ids], ["content_chunks", "source_id", ids], ["attempts", "student_id", us], ["quiz_sessions", "student_id", us], ["highlights", "student_id", us], ["ai_cache", "sources->0->>label", []]]) if (list.length) await svc.from(t).delete().in(col, list);
  for (const t of ["flashcards", "notes"]) await svc.from(t).delete().eq("topic_id", topic); for (const x of m) await svc.from("mcq_options").delete().eq("mcq_id", x.id);
  const e = [(await svc.from("mcqs").delete().eq("topic_id", topic)).error, (await svc.from("topic_progress").delete().eq("topic_id", topic)).error, (await svc.from("topics").delete().eq("id", topic)).error].filter(Boolean); for (const u of users) await rmUser(u); ok("clean-up: topic, notes, questions and files are gone", !e.length && !(await svc.from("topics").select("id").eq("id", topic)).data.length, e.map((x) => x.message).join());
}
done();

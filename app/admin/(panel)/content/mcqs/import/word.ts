"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { FormMsg } from "@/components/Form";
import { readDocx, type WordPicture } from "@/lib/admin/docx";
import { MCQ_IMAGES, storePicture } from "@/lib/admin/images";
import { stemHash } from "@/lib/admin/import";
import { fileFrom } from "@/lib/admin/parts";
import type { Shown } from "@/lib/admin/preview";
import { parseMcqs, type WordMcq } from "@/lib/admin/word";
import { answered } from "@/lib/rich";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";

export type WordState = FormMsg & { topic?: string; found?: (Shown & { name: string; problems: string[] })[] };
const MAX_QUESTIONS = 200, MAX_BYTES = 40 * 1024 * 1024;

/** The picture as Word shows it (a part cut away in Word stays away). Throws when the format cannot be read. */
async function drawn({ bytes, crop }: WordPicture): Promise<Buffer> {
  let img = sharp(bytes);
  if (crop) { const { width, height } = await img.metadata(), [l, t, r, b] = crop, at = { left: Math.round(l * width), top: Math.round(t * height), width: Math.round((1 - l - r) * width), height: Math.round((1 - t - b) * height) }; if (at.width > 0 && at.height > 0) img = img.extract(at); }
  return img.png().toBuffer();
}

type Ready = WordMcq & { drawn: { stem?: Buffer; why?: Buffer } };
/** Reads the document and checks every question, also against the questions this topic already has. Preview and import both start here. */
async function read(file: File, topic: string): Promise<Ready[]> {
  const list = parseMcqs(readDocx(new Uint8Array(await file.arrayBuffer())));
  if (!list.length) throw new Error("No questions were found. Each one starts with its number, like “Q1.” Download the template to see the format.");
  if (list.length > MAX_QUESTIONS) throw new Error(`This document has ${list.length} questions. Import at most ${MAX_QUESTIONS} at a time.`);
  const { data } = await createAdminClient().from("mcqs").select("stem_hash").eq("topic_id", topic).neq("status", "removed").limit(10000);
  const known = new Set((data ?? []).map((x) => x.stem_hash)), here = new Map<string, string>(), out: Ready[] = [];
  for (const q of list) {
    const ready: Ready = { ...q, problems: [...q.problems], drawn: {} }, hash = stemHash(q.stem);
    if (q.stem) {
      if (known.has(hash)) ready.problems.push("Duplicate: this topic already has this question");
      else if (here.has(hash)) ready.problems.push(`Duplicate: the same question as ${here.get(hash)} in this document`);
      else here.set(hash, q.name);
    }
    for (const [at, pic, where] of [["stem", q.stemPicture, "question"], ["why", q.picture, "explanation"]] as const) if (pic) {
      try { ready.drawn[at] = await drawn(pic); } catch { ready.problems.push(`The picture in the ${where} cannot be read. Take a screenshot of it and paste that instead`); }
    }
    out.push(ready);
  }
  return out;
}

/** A small copy inside the answer itself: nothing is stored before the import. */
async function small(png?: Buffer) {
  if (!png) return undefined;
  const { data, info } = await sharp(png).resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).webp({ quality: 60 }).toBuffer({ resolveWithObject: true });
  return { url: `data:image/webp;base64,${data.toString("base64")}`, w: info.width, h: info.height };
}

/** One Word document for one topic: first a preview, then the good questions go to Check & Publish. Nothing is ever published from here. */
export async function importWord(_: WordState, fd: FormData): Promise<WordState> {
  const me = await requireAdmin(["author", "superadmin"]), db = createAdminClient(), topic = String(fd.get("topic") ?? "");
  const { data: known } = /^[0-9a-f-]{36}$/.test(topic) ? await db.from("topics").select("id").eq("id", topic).maybeSingle() : { data: null };
  if (!known) return { error: "Choose the topic these questions belong to." };
  const file = await fileFrom(fd, "file", me.id);
  if (!file) return { error: "Choose the Word document." };
  if (file.size > MAX_BYTES) return { error: "The document is too large (limit 40 MB)." };
  let list: Ready[];
  try { list = await read(file, topic); } catch (e) { return { error: e instanceof Error ? e.message : "The document could not be read." }; }
  const good = list.filter((q) => !q.problems.length);

  if (fd.get("intent") !== "import") return {
    topic, found: await Promise.all(list.map(async (q) => ({
      name: q.name, problems: q.problems, stem: q.stem, rich: q.formatted.stem, image: await small(q.drawn.stem), options: q.options.map((o) => ({ id: o.label, label: o.label, text: o.text, rich: q.formatted.o?.[o.label]?.text })),
      answer: { correctId: q.correct, explanations: Object.fromEntries(q.options.map((o) => [o.label, o.explanation])), image: await small(q.drawn.why), keyPoint: q.keyPoint || undefined, rich: answered(q.formatted, q.keyPoint, q.options.map((o) => ({ ...o, id: o.label }))) },
    }))),
  };

  if (!good.length) return { error: "There is no complete question to import." };
  if (!r2Configured() && good.some((q) => q.drawn.stem || q.drawn.why)) return { error: "File storage (R2) is not set up yet, so the pictures cannot be saved." };
  const stored: string[] = [], began = Date.now(), undo = async () => { await Promise.all(stored.map((k) => r2Delete(k).catch(() => null))); };
  const keep = async (png?: Buffer) => { if (!png) return null; const key = await storePicture(png, MCQ_IMAGES); stored.push(key); return key; };
  let batch = "";
  try {
    const pics = new Map<Ready, [string | null, string | null]>();
    for (let i = 0; i < good.length; i += 6) await Promise.all(good.slice(i, i + 6).map(async (q) => pics.set(q, [await keep(q.drawn.stem), await keep(q.drawn.why)])));
    const { data: b, error: e0 } = await db.from("import_batches").insert({ uploader_id: me.id, filename: file.name.slice(0, 200), row_count: good.length }).select("id").single();
    if (e0) throw e0;
    batch = b.id;
    const rows = good.map((q, i) => ({ q, id: randomUUID(), at: new Date(began + i).toISOString() })); // one after the other, so lists keep the order of the document
    const { error: e1 } = await db.from("mcqs").insert(rows.map(({ q, id, at }) => ({ id, topic_id: topic, stem: q.stem, key_point: q.keyPoint || null, formatted: q.formatted, image_r2_key: pics.get(q)![0], explanation_image_r2_key: pics.get(q)![1], author_id: me.id, status: "draft", import_batch_id: batch, created_at: at })));
    if (e1) throw e1;
    const { error: e2 } = await db.from("mcq_options").insert(rows.flatMap(({ q, id }) => q.options.map((o, i) => ({ ...o, mcq_id: id, position: i }))));
    // Whole only now: all of them go to Check & Publish together, as one batch.
    const e3 = e2 ?? (await db.from("mcqs").update({ status: "waiting_for_checking" }).eq("import_batch_id", batch)).error;
    if (e3) { await db.from("mcqs").delete().eq("import_batch_id", batch); throw e3; }
  } catch { await undo(); return { error: "The questions were not saved. Nothing was imported, please try again." }; }
  await audit(me.id, "mcq.word_imported", "import_batches", batch, { imported: good.length, skipped: list.length - good.length });
  revalidatePath("/admin/content/mcqs");
  redirect(`/admin/content/mcqs?batch=${batch}&imported=${good.length}&skipped=${list.length - good.length}`);
}

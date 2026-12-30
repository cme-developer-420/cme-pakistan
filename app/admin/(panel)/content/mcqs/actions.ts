"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { MCQ_IMAGES, MCQ_PICTURES, storeImage } from "@/lib/admin/images";
import { fileFrom } from "@/lib/admin/parts";
import { replaceChange } from "@/lib/admin/publish";
import { purgeMcq } from "@/lib/admin/purge";
import { r2Configured, r2Delete } from "@/lib/r2";
import { audit } from "@/lib/audit";

export type McqMsg = { error?: string };
const LABELS = ["A", "B", "C", "D", "E"] as const;

type Parsed = {
  topicId: string; stem: string; difficulty: string | null; sourceTag: string | null; keyPoint: string | null;
  options: { label: string; text: string; explanation: string; is_correct: boolean }[]; correct: string;
};

async function parse(fd: FormData, strict: boolean): Promise<Parsed | string> {
  const label = String(fd.get("topic") ?? "").trim();
  const opts = await topicOptions();
  const topic = opts.find((o) => o.label === label);
  if (!topic) return "Please pick the topic from the list (start typing its name).";
  const stem = String(fd.get("stem") ?? "").trim();
  if (!stem) return "Please type the question.";
  const keyPoint = String(fd.get("key_point") ?? "").replace(/\s+/g, " ").trim() || null;
  const correct = String(fd.get("correct") ?? "");
  const options = LABELS.map((l) => ({
    label: l, text: String(fd.get(`text_${l}`) ?? "").trim(), explanation: String(fd.get(`exp_${l}`) ?? "").trim(), is_correct: l === correct,
  })).filter((o) => o.text);
  if (options.length < 2) return "Please add at least two answer options.";
  if (strict) {
    if (options.length < 4) return "Please give options A to D (E is optional).";
    if (!options.some((o) => o.is_correct)) return "Please mark the correct answer.";
    const missing = options.find((o) => !o.explanation);
    if (missing) return `Option ${missing.label} needs an explanation (why it is right or wrong).`;
  } else if (correct && !options.some((o) => o.label === correct)) return "The correct answer must be one of the options you filled in.";
  return {
    topicId: topic.id, stem, options, correct, keyPoint,
    difficulty: String(fd.get("difficulty") ?? "").trim() || null,
    sourceTag: String(fd.get("source_tag") ?? "").trim() || null,
  };
}

/** Stores the pictures chosen in the form: the one of the question and the diagram of the explanation. */
async function picturesFrom(fd: FormData, owner: string): Promise<{ keys: { [F in (typeof MCQ_PICTURES)[number][0]]?: string }; error?: string }> {
  const keys: { image?: string; explanation_image?: string } = {};
  try {
    for (const [field] of MCQ_PICTURES) {
      const f = await fileFrom(fd, field, owner); if (!f) continue;
      if (!r2Configured()) return { keys, error: "File storage (R2) is not set up yet, so pictures cannot be saved. Remove the picture or try again later." };
      keys[field] = await storeImage(f, MCQ_IMAGES);
    }
    return { keys };
  } catch (e) { await drop(Object.values(keys)); return { keys: {}, error: e instanceof Error ? e.message : "Could not save the picture." }; }
}
const drop = async (keys: (string | null | undefined)[]) => { if (r2Configured()) for (const k of keys) if (k) await r2Delete(k); };

export async function saveMcq(_: McqMsg, fd: FormData): Promise<McqMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const submit = fd.get("intent") === "submit";
  const p = await parse(fd, submit);
  if (typeof p === "string") return { error: p };
  const pics = await picturesFrom(fd, me.id);
  if (pics.error) return { error: pics.error };
  const id = String(fd.get("id") ?? "");
  const db = createAdminClient();
  const fields = { topic_id: p.topicId, stem: p.stem, difficulty: p.difficulty, source_tag: p.sourceTag, key_point: p.keyPoint };

  if (!id) {
    const { data, error } = await db.from("mcqs").insert({
      ...fields, ...Object.fromEntries(MCQ_PICTURES.map(([f, col]) => [col, pics.keys[f] ?? null])), author_id: me.id, status: "draft",
    }).select("id").single();
    if (error || !data) { await drop(Object.values(pics.keys)); return { error: "Could not save. Please try again." }; }
    await db.from("mcq_options").insert(p.options.map((o, i) => ({ ...o, mcq_id: data.id, position: i })));
    if (submit) await db.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", data.id);
    await audit(me.id, "mcq.created", "mcqs", data.id);
    redirect(`/admin/content/mcqs/${data.id}?saved=1`);
  }

  const { data: cur } = await db.from("mcqs").select("id,status,author_id,image_r2_key,explanation_image_r2_key").eq("id", id).single();
  if (!cur) return { error: "This question no longer exists." };

  if (cur.status === "draft") {
    const now = Object.fromEntries(MCQ_PICTURES.map(([f, col]) => [col, pics.keys[f] ?? (fd.get(`remove_${f}`) === "on" ? null : cur[col])]));
    await db.from("mcqs").update({ ...fields, ...now }).eq("id", id);
    await drop(MCQ_PICTURES.map(([, col]) => (cur[col] !== now[col] ? cur[col] : null))); // replaced or removed: the old file goes at once
    await db.from("mcq_options").delete().eq("mcq_id", id).not("label", "in", `(${p.options.map((o) => o.label).join(",")})`);
    await db.from("mcq_options").update({ is_correct: false }).eq("mcq_id", id);
    await db.from("mcq_options").upsert(p.options.map((o, i) => ({ ...o, mcq_id: id, position: i })), { onConflict: "mcq_id,label" });
    if (submit) await db.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", id);
    revalidatePath(`/admin/content/mcqs/${id}`);
    redirect(`/admin/content/mcqs/${id}?saved=1`);
  }
  if (cur.status === "published" || cur.status === "hidden") {
    if (!submit) return { error: "Changes to published questions must be sent for checking. Students keep seeing the current version until then." };
    // Edit-as-new-version: students keep the old version live until this is checked and published.
    // A change that is still waiting is replaced, and a picture it brought stays unless another one is chosen or it is removed.
    const failed = await replaceChange("mcq", id, me.id, (was) => ({ ...fields, options: p.options, ...Object.fromEntries(MCQ_PICTURES.flatMap(([f]) => {
      const off = fd.get(`remove_${f}`) === "on", now = pics.keys[f] ?? (off ? null : was[`new_${f}_key`] ?? null);
      return [[`new_${f}_key`, now], [`remove_${f}`, !now && (off || !!was[`remove_${f}`])]];
    })) }));
    if (failed) { await drop(Object.values(pics.keys)); return { error: failed }; }
    await audit(me.id, "mcq.edit_submitted", "mcqs", id);
    redirect(`/admin/content/mcqs/${id}?edit=1`);
  }
  return { error: "This question is waiting for checking and cannot be edited right now." };
}

/** Drafts ticked in the list: send for checking, or remove. Only a complete question can be sent. */
export async function manyMcqs(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]), ids = fd.getAll("id").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200), remove = fd.get("op") === "remove";
  const db = createAdminClient(), { data } = ids.length ? await db.from("mcqs").select("id, mcq_options(explanation, is_correct)").in("id", ids).eq("status", "draft") : { data: [] };
  const whole = (o: { explanation: string | null; is_correct: boolean }[]) => o.length >= 4 && o.filter((x) => x.is_correct).length === 1 && o.every((x) => x.explanation?.trim());
  const go = (data ?? []).filter((m) => remove || whole(m.mcq_options)).map((m) => m.id);
  const n = go.length ? (await db.from("mcqs").update({ status: remove ? "removed" : "waiting_for_checking" }).in("id", go).eq("status", "draft").select("id")).data?.length ?? 0 : 0;
  await audit(me.id, remove ? "mcq.many_removed" : "mcq.many_sent", "mcqs", null, { n });
  revalidatePath("/admin/content/mcqs");
  redirect(`/admin/content/mcqs?status=draft&${remove ? "removed" : "sent"}=${n}&left=${ids.length - n}`);
}

/** hide / unhide / remove / restore / purge */
export async function mcqLifecycle(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id"));
  const op = String(fd.get("op"));
  const db = createAdminClient();
  const { data: m } = await db.from("mcqs").select("status").eq("id", id).single();
  if (!m) return;
  const next: Record<string, [string[], string]> = {
    hide: [["published"], "hidden"], unhide: [["hidden"], "published"],
    remove: [["draft", "waiting_for_checking", "published", "hidden"], "removed"], restore: [["removed"], "hidden"],
    recall: [["waiting_for_checking"], "draft"],
  };
  if (op === "purge") {
    if (r2Configured() && (await purgeMcq(id))) await audit(me.id, "mcq.purged", "mcqs", id);
  } else if (next[op] && next[op][0].includes(m.status)) {
    await db.from("mcqs").update({ status: next[op][1] }).eq("id", id);
  }
  revalidatePath("/admin/content/mcqs");
  revalidatePath(`/admin/content/mcqs/${id}`);
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { storeMcqImage } from "@/lib/admin/images";
import { r2Configured, r2Delete } from "@/lib/r2";
import { audit } from "@/lib/audit";

export type McqMsg = { error?: string };
const LABELS = ["A", "B", "C", "D", "E"] as const;

type Parsed = {
  topicId: string; stem: string; difficulty: string | null; sourceTag: string | null;
  options: { label: string; text: string; explanation: string; is_correct: boolean }[]; correct: string;
};

async function parse(fd: FormData, strict: boolean): Promise<Parsed | string> {
  const label = String(fd.get("topic") ?? "").trim();
  const opts = await topicOptions();
  const topic = opts.find((o) => o.label === label);
  if (!topic) return "Please pick the topic from the list (start typing its name).";
  const stem = String(fd.get("stem") ?? "").trim();
  if (!stem) return "Please type the question.";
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
    topicId: topic.id, stem, options, correct,
    difficulty: String(fd.get("difficulty") ?? "").trim().slice(0, 40) || null,
    sourceTag: String(fd.get("source_tag") ?? "").trim().slice(0, 80) || null,
  };
}

async function imageFrom(fd: FormData): Promise<{ key?: string; error?: string }> {
  const f = fd.get("image");
  if (!(f instanceof File) || f.size === 0) return {};
  if (!r2Configured()) return { error: "File storage (R2) is not set up yet, so pictures cannot be saved. Remove the picture or try again later." };
  try { return { key: await storeMcqImage(f) }; } catch (e) { return { error: e instanceof Error ? e.message : "Could not save the picture." }; }
}

export async function saveMcq(_: McqMsg, fd: FormData): Promise<McqMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const submit = fd.get("intent") === "submit";
  const p = await parse(fd, submit);
  if (typeof p === "string") return { error: p };
  const img = await imageFrom(fd);
  if (img.error) return { error: img.error };
  const id = String(fd.get("id") ?? "");
  const db = createAdminClient();
  const removeImage = fd.get("remove_image") === "on";

  if (!id) {
    const { data, error } = await db.from("mcqs").insert({
      topic_id: p.topicId, stem: p.stem, difficulty: p.difficulty, source_tag: p.sourceTag,
      image_r2_key: img.key ?? null, author_id: me.id, status: "draft",
    }).select("id").single();
    if (error || !data) return { error: "Could not save. Please try again." };
    await db.from("mcq_options").insert(p.options.map((o, i) => ({ ...o, mcq_id: data.id, position: i })));
    if (submit) await db.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", data.id);
    await audit(me.id, "mcq.created", "mcqs", data.id);
    redirect(`/admin/content/mcqs/${data.id}?saved=1`);
  }

  const { data: cur } = await db.from("mcqs").select("id,status,author_id,image_r2_key").eq("id", id).single();
  if (!cur) return { error: "This question no longer exists." };

  if (cur.status === "draft") {
    // Image replaced or removed: delete the old R2 object right away (storage hygiene).
    const imageKey = img.key ?? (removeImage ? null : cur.image_r2_key);
    await db.from("mcqs").update({ topic_id: p.topicId, stem: p.stem, difficulty: p.difficulty, source_tag: p.sourceTag, image_r2_key: imageKey }).eq("id", id);
    if (cur.image_r2_key && cur.image_r2_key !== imageKey && r2Configured()) await r2Delete(cur.image_r2_key);
    await db.from("mcq_options").delete().eq("mcq_id", id).not("label", "in", `(${p.options.map((o) => o.label).join(",")})`);
    await db.from("mcq_options").update({ is_correct: false }).eq("mcq_id", id);
    await db.from("mcq_options").upsert(p.options.map((o, i) => ({ ...o, mcq_id: id, position: i })), { onConflict: "mcq_id,label" });
    if (submit) await db.from("mcqs").update({ status: "waiting_for_checking" }).eq("id", id);
    revalidatePath(`/admin/content/mcqs/${id}`);
    redirect(`/admin/content/mcqs/${id}?saved=1`);
  }
  if (cur.status === "published" || cur.status === "hidden") {
    if (!submit) return { error: "Changes to published questions must be sent for checking. Students keep seeing the current version until then." };
    // Edit-as-new-version: students keep the old version live until a different person publishes this.
    await db.from("content_edits").insert({
      target_kind: "mcq", target_id: id, author_id: me.id, status: "waiting_for_checking",
      payload: { topic_id: p.topicId, stem: p.stem, difficulty: p.difficulty, source_tag: p.sourceTag, options: p.options,
        new_image_key: img.key ?? null, remove_image: removeImage && !img.key },
    });
    await audit(me.id, "mcq.edit_submitted", "mcqs", id);
    redirect(`/admin/content/mcqs/${id}?edit=1`);
  }
  return { error: "This question is waiting for checking and cannot be edited right now." };
}

/** hide / unhide / remove / restore / purge */
export async function mcqLifecycle(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id"));
  const op = String(fd.get("op"));
  const db = createAdminClient();
  const { data: m } = await db.from("mcqs").select("status,image_r2_key").eq("id", id).single();
  if (!m) return;
  const next: Record<string, [string[], string]> = {
    hide: [["published"], "hidden"], unhide: [["hidden"], "published"],
    remove: [["draft", "waiting_for_checking", "published", "hidden"], "removed"], restore: [["removed"], "hidden"],
    recall: [["waiting_for_checking"], "draft"],
  };
  if (op === "purge") {
    if (m.status !== "removed") return;
    if (m.image_r2_key && r2Configured()) await r2Delete(m.image_r2_key);
    await db.from("mcq_options").delete().eq("mcq_id", id);
    await db.from("mcqs").update({ stem: "[deleted]", image_r2_key: null, purged_at: new Date().toISOString() }).eq("id", id);
    await audit(me.id, "mcq.purged", "mcqs", id);
  } else if (next[op] && next[op][0].includes(m.status)) {
    await db.from("mcqs").update({ status: next[op][1] }).eq("id", id);
  }
  revalidatePath("/admin/content/mcqs");
  revalidatePath(`/admin/content/mcqs/${id}`);
}

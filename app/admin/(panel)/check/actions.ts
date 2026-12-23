"use server";

import { redirect } from "next/navigation";
import { indexSource } from "@/lib/ai/chunks";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { applyEdit } from "@/lib/admin/publish";
import { audit } from "@/lib/audit";

const TABLE = { mcq: "mcqs", note: "notes", mock: "mock_exams", card: "flashcards" } as const;
type Kind = keyof typeof TABLE | "edit";

export type CheckMsg = { error?: string };

/** Publish. The database also refuses when the reviewer is the author (checked in triggers). */
export async function publishItem(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const kind = String(fd.get("kind")) as Kind, id = String(fd.get("id"));
  const db = createAdminClient();
  let err: string | null = null;
  if (kind === "edit") err = await applyEdit(id, me.id);
  else if (kind in TABLE) {
    const { data: row } = await db.from(TABLE[kind]).select("author_id").eq("id", id).single();
    if (row?.author_id === me.id) err = "You wrote this, so someone else must publish it.";
    else if (kind === "card" && !(await db.from("site_settings").select("value").eq("key", "flashcard_new_per_day").maybeSingle()).data?.value) err = "Set the number of new flashcards a day in Settings first. Without it no student can start a card.";
    else {
      const { error } = await db.from(TABLE[kind]).update({ status: "published", reviewer_id: me.id, review_note: null, ...(kind === "card" && { needs_check: false }) }).eq("id", id).eq("status", "waiting_for_checking");
      if (error) err = error.message.replace(/^.*?: /, "");
      else if (kind === "note") await indexSource(id).catch(() => null); // AI passages; cron retries on failure
    }
  }
  revalidatePath("/admin/check");
  redirect(err ? `/admin/check/${kind}/${id}?error=${encodeURIComponent(err)}` : "/admin/check?published=1");
}

export async function sendBack(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const kind = String(fd.get("kind")) as Kind, id = String(fd.get("id"));
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  if (!note) redirect(`/admin/check/${kind}/${id}?error=${encodeURIComponent("Please write a short note for the author.")}`);
  const db = createAdminClient();
  if (kind === "edit") {
    const { data: e } = await db.from("content_edits").update({ status: "sent_back", review_note: note, reviewer_id: me.id }).eq("id", id).eq("status", "waiting_for_checking").select("payload").maybeSingle();
    const file = e?.payload.r2_key ?? e?.payload.new_image_key; // the upload of a change that is not used
    if (file && r2Configured()) await r2Delete(file);
  }
  else if (kind in TABLE) await db.from(TABLE[kind]).update({ status: "draft", review_note: note }).eq("id", id).eq("status", "waiting_for_checking");
  await audit(me.id, "review.sent_back", kind, id, { note });
  redirect("/admin/check?sentback=1");
}

/** Batch approve: only after the reviewer opened enough items of the batch (no blind bulk publish). */
export async function approveBatch(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const batch = String(fd.get("batch"));
  const db = createAdminClient();
  const { data: items } = await db.from("mcqs").select("id, author_id").eq("import_batch_id", batch).eq("status", "waiting_for_checking");
  if (!items?.length) redirect("/admin/check");
  const need = Math.min(items.length, Math.max(3, Math.ceil(items.length * 0.1)));
  const { data: opened } = await db.from("audit_log").select("target_id").eq("actor_id", me.id).eq("action", "review.opened").in("target_id", items.map((i) => i.id));
  const seen = new Set((opened ?? []).map((o) => o.target_id)).size;
  if (seen < need) redirect(`/admin/check?error=${encodeURIComponent(`Open at least ${need} questions from this batch first (you opened ${seen}).`)}`);
  let skipped = 0;
  for (const it of items) {
    if (it.author_id === me.id) { skipped++; continue; }
    const { error } = await db.from("mcqs").update({ status: "published", reviewer_id: me.id }).eq("id", it.id);
    if (error) skipped++;
  }
  redirect(`/admin/check?published=1${skipped ? `&skipped=${skipped}` : ""}`);
}

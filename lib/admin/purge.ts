import { createAdminClient } from "@/lib/supabase/admin";
import { r2Delete } from "@/lib/r2";

/** Permanently remove a question: its text, options, explanations and pictures. The row and its public ID stay, so nothing dangles. */
export async function purgeMcq(id: string) {
  const db = createAdminClient(), { data: m } = await db.from("mcqs").select("image_r2_key, explanation_image_r2_key").eq("id", id).eq("status", "removed").is("purged_at", null).maybeSingle();
  if (!m) return false;
  for (const key of [m.image_r2_key, m.explanation_image_r2_key]) if (key) await r2Delete(key);
  await db.from("mcq_options").delete().eq("mcq_id", id);
  await db.from("mcqs").update({ stem: "[deleted]", key_point: null, formatted: null, image_r2_key: null, explanation_image_r2_key: null, purged_at: new Date().toISOString() }).eq("id", id);
  return true;
}

/**
 * Permanently remove a note: its R2 file, extracted text and AI passages.
 * The row stays (marked purged) so history, audit and bookmarks never dangle. Idempotent.
 */
export async function purgeFile(id: string) {
  const db = createAdminClient();
  const { data: row } = await db.from("notes").select("r2_key, status, purged_at").eq("id", id).single();
  if (!row || row.status !== "removed" || row.purged_at) return false;
  if (row.r2_key) await r2Delete(row.r2_key);
  await db.from("content_chunks").delete().eq("source_type", "note").eq("source_id", id);
  // A change that was still waiting for these notes has nothing left to change: its uploaded file goes too.
  const { data: waiting } = await db.from("content_edits").select("id, payload").eq("target_kind", "note").eq("target_id", id).eq("status", "waiting_for_checking");
  for (const e of waiting ?? []) {
    if (e.payload.r2_key) await r2Delete(e.payload.r2_key);
    await db.from("content_edits").update({ status: "sent_back", review_note: "The notes were deleted." }).eq("id", e.id);
  }
  await db.from("notes").update({ r2_key: null, extracted_text: null, purged_at: new Date().toISOString() }).eq("id", id);
  return true;
}

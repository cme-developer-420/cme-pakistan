import { createAdminClient } from "@/lib/supabase/admin";
import { r2Delete } from "@/lib/r2";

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

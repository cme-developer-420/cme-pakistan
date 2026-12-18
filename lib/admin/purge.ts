import { createAdminClient } from "@/lib/supabase/admin";
import { r2Delete, r2DeletePrefix } from "@/lib/r2";

/**
 * Permanently remove a note/chapter: R2 file(s), derived range files, extracted text and AI chunks.
 * The row stays (marked purged) so history, audit and bookmarks never dangle. Idempotent.
 */
export async function purgeFile(table: "notes" | "textbook_chapters", id: string) {
  const db = createAdminClient();
  const { data: row } = await db.from(table).select("r2_key, status, purged_at").eq("id", id).single();
  if (!row || row.status !== "removed" || row.purged_at) return false;
  if (row.r2_key) await r2Delete(row.r2_key);
  if (table === "textbook_chapters") await r2DeletePrefix(`derived/${id}/`);
  await db.from("content_chunks").delete().eq("source_type", table === "notes" ? "note" : "chapter").eq("source_id", id);
  await db.from(table).update({ r2_key: null, extracted_text: null, purged_at: new Date().toISOString() }).eq("id", id);
  return true;
}

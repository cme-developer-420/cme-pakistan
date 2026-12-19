import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete, r2DeletePrefix } from "@/lib/r2";
import { indexSource } from "@/lib/ai/chunks";

type Opt = { label: string; text: string; explanation: string; is_correct: boolean };

/** Apply an approved edit to the live row (called only after the reviewer check). */
export async function applyEdit(editId: string, reviewerId: string): Promise<string | null> {
  const db = createAdminClient();
  const { data: e } = await db.from("content_edits").select("*").eq("id", editId).single();
  if (!e || e.status !== "waiting_for_checking") return "This change is no longer waiting.";
  // Marking the edit published FIRST lets the database enforce reviewer != author.
  const { error: pubErr } = await db.from("content_edits").update({ status: "published", reviewer_id: reviewerId }).eq("id", editId);
  if (pubErr) return pubErr.message.includes("different reviewer") ? "You wrote this change, so someone else must publish it." : "Could not publish.";
  const p = e.payload as Record<string, unknown>;

  if (e.target_kind === "mcq") {
    const { data: cur } = await db.from("mcqs").select("image_r2_key, content_version").eq("id", e.target_id).single();
    const newKey = (p.new_image_key as string | null) ?? null;
    const image = newKey ?? (p.remove_image ? null : cur?.image_r2_key ?? null);
    await db.from("mcqs").update({
      topic_id: p.topic_id, stem: p.stem, difficulty: p.difficulty, source_tag: p.source_tag, image_r2_key: image,
      content_version: (cur?.content_version ?? 1) + 1, reviewer_id: reviewerId,
    }).eq("id", e.target_id);
    const opts = p.options as Opt[];
    await db.from("mcq_options").delete().eq("mcq_id", e.target_id).not("label", "in", `(${opts.map((o) => o.label).join(",")})`);
    await db.from("mcq_options").update({ is_correct: false }).eq("mcq_id", e.target_id);
    await db.from("mcq_options").upsert(opts.map((o, i) => ({ ...o, mcq_id: e.target_id, position: i })), { onConflict: "mcq_id,label" });
    if (cur?.image_r2_key && cur.image_r2_key !== image && r2Configured()) await r2Delete(cur.image_r2_key); // replaced image: old object deleted
  } else if (e.target_kind === "note" || e.target_kind === "chapter") {
    const table = e.target_kind === "note" ? "notes" : "textbook_chapters";
    const { data: cur } = await db.from(table).select("r2_key, content_version").eq("id", e.target_id).single();
    if (p.r2_key) {
      await db.from(table).update({
        r2_key: p.r2_key, page_count: p.page_count, extracted_text: p.extracted_text, text_status: "ready", text_error: null,
        ...(p.title ? { title: p.title } : {}), content_version: (cur?.content_version ?? 1) + 1, reviewer_id: reviewerId,
      }).eq("id", e.target_id);
      if (cur?.r2_key && cur.r2_key !== p.r2_key && r2Configured()) await r2Delete(cur.r2_key);
      // text changed: drop old AI chunks and derived range files; they are rebuilt from the new version
      await db.from("content_chunks").delete().eq("source_type", e.target_kind).eq("source_id", e.target_id);
      if (e.target_kind === "chapter" && r2Configured()) await r2DeletePrefix(`derived/${e.target_id}/`);
    }
    if (e.target_kind === "chapter" && Array.isArray(p.ticks)) {
      await db.from("chapter_topics").delete().eq("chapter_id", e.target_id);
      const ticks = p.ticks as { topic_id: string; page_from: number; page_to: number }[];
      if (ticks.length) await db.from("chapter_topics").insert(ticks.map((t) => ({ ...t, chapter_id: e.target_id })));
      if (r2Configured()) await r2DeletePrefix(`derived/${e.target_id}/`);
    }
    await indexSource(e.target_kind, e.target_id).catch(() => null); // rebuild AI passages for the new text/ticks; cron retries on failure
  }
  return null;
}

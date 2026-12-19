import { createAdminClient } from "@/lib/supabase/admin";
import { embed } from "@/lib/ai/provider";

const MAX_CHUNK = 1200;

/** Split one page of extracted text into passages of at most MAX_CHUNK characters at sentence ends. */
export function splitPage(text: string): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 20) return [];
  if (t.length <= MAX_CHUNK) return [t];
  const out: string[] = []; let cur = "";
  for (const s of t.split(/(?<=[.!?;:])\s+/)) {
    if (cur && (cur + " " + s).length > MAX_CHUNK) { out.push(cur); cur = ""; }
    if (s.length > MAX_CHUNK) { for (let i = 0; i < s.length; i += MAX_CHUNK) out.push(s.slice(i, i + MAX_CHUNK)); continue; }
    cur = cur ? cur + " " + s : s;
  }
  if (cur) out.push(cur);
  return out;
}

/** extracted_text keeps pages separated by a blank line (see lib/pdf.ts). */
export const pagesOf = (extracted: string | null) => (extracted ?? "").split("\n\n");

type ChunkRow = { source_type: "note" | "chapter"; source_id: string; topic_id: string; page_from: number; page_to: number; chunk_index: number; chunk_text: string; content_version: number; embedding?: string };

/**
 * (Re)build the AI passages for one PUBLISHED note or textbook chapter at its current version.
 * Chapters are indexed per ticked topic, only inside that topic's page range. Unpublished → passages removed.
 */
export async function indexSource(kind: "note" | "chapter", id: string): Promise<number> {
  const db = createAdminClient();
  const rows: ChunkRow[] = [];
  if (kind === "note") {
    const { data: n } = await db.from("notes").select("id, topic_id, status, extracted_text, content_version").eq("id", id).maybeSingle();
    if (n?.status === "published" && n.topic_id) {
      pagesOf(n.extracted_text).forEach((page, i) => splitPage(page).forEach((text) => rows.push({
        source_type: "note", source_id: id, topic_id: n.topic_id, page_from: i + 1, page_to: i + 1, chunk_index: rows.length, chunk_text: text, content_version: n.content_version,
      })));
    }
  } else {
    const [{ data: c }, { data: ticks }] = await Promise.all([
      db.from("textbook_chapters").select("id, status, extracted_text, content_version").eq("id", id).maybeSingle(),
      db.from("chapter_topics").select("topic_id, page_from, page_to").eq("chapter_id", id),
    ]);
    if (c?.status === "published") {
      const pages = pagesOf(c.extracted_text);
      for (const t of ticks ?? []) {
        let idx = 0;
        for (let p = t.page_from; p <= Math.min(t.page_to, pages.length); p++) splitPage(pages[p - 1]).forEach((text) => rows.push({
          source_type: "chapter", source_id: id, topic_id: t.topic_id, page_from: p, page_to: p, chunk_index: idx++, chunk_text: text, content_version: c.content_version,
        }));
      }
    }
  }
  if (rows.length) {
    for (let i = 0; i < rows.length; i += 64) {
      const batch = rows.slice(i, i + 64);
      const vecs = await embed(batch.map((r) => r.chunk_text)).catch(() => null); // keyword search still works without
      if (vecs) batch.forEach((r, j) => { r.embedding = `[${vecs[j].join(",")}]`; });
    }
  }
  await db.from("content_chunks").delete().eq("source_type", kind).eq("source_id", id);
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("content_chunks").insert(rows.slice(i, i + 200));
    if (error) throw new Error("Could not save AI passages.");
  }
  return rows.length;
}

/** Self-heal: index published sources whose passages are missing or from an older version (runs from cron). */
export async function indexMissing(limit = 25): Promise<number> {
  const db = createAdminClient();
  const [{ data: notes }, { data: chapters }, { data: have }] = await Promise.all([
    db.from("notes").select("id, content_version").eq("status", "published").not("extracted_text", "is", null).limit(5000),
    db.from("textbook_chapters").select("id, content_version").eq("status", "published").not("extracted_text", "is", null).limit(5000),
    db.rpc("indexed_sources"),
  ]);
  const ok = new Set(((have ?? []) as { source_id: string; content_version: number }[]).map((h) => `${h.source_id}:${h.content_version}`));
  const todo = [
    ...(notes ?? []).filter((n) => !ok.has(`${n.id}:${n.content_version}`)).map((n) => ["note", n.id] as const),
    ...(chapters ?? []).filter((c) => !ok.has(`${c.id}:${c.content_version}`)).map((c) => ["chapter", c.id] as const),
  ].slice(0, limit);
  let done = 0;
  for (const [k, id] of todo) { try { await indexSource(k, id); done++; } catch { /* retried on the next run */ } }
  return done;
}

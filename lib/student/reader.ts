import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2File, type StoredFile } from "@/lib/r2";
import { getCatalog, plural, type NoteItem, type NoteKind } from "@/lib/student/catalog";
import { requireViewer } from "@/lib/auth/session";

const URL_SECONDS = 300; // short-lived; the viewer asks for a fresh one

export type Readable =
  | { state: "open"; kind: NoteKind; id: string; title: string; topicId: string; file: StoredFile; pages: number | null }
  | { state: "locked"; kind: NoteKind; id: string; title: string }
  | { state: "missing" };

/**
 * One note. Access is decided by RLS on the student's own client (free preview or paid);
 * only after that does the service role read the private R2 key and sign a short URL.
 */
export async function openNote(noteId: string): Promise<Readable> {
  if (!/^[0-9a-f-]{36}$/.test(noteId)) return { state: "missing" };
  const sb = await createClient(), db = createAdminClient();
  const [{ data: allowed }, { data: row }] = await Promise.all([ // RLS answers "may this student open it"; the second read is only for the lock card and the signing below
    sb.from("notes").select("id").eq("id", noteId).maybeSingle(),
    db.from("notes").select("id, kind, title, topic_id, r2_key, page_count, status").eq("id", noteId).maybeSingle(),
  ]);
  if (!row || row.status !== "published" || !row.r2_key) return { state: "missing" };
  if (!(await getCatalog()).topics.some((t) => t.id === row.topic_id)) return { state: "missing" }; // hidden topics (and what a live check made) are not there
  if (!allowed) return { state: "locked", kind: row.kind, id: row.id, title: row.title };
  return { state: "open", kind: row.kind, id: row.id, title: row.title, topicId: row.topic_id, file: await r2File(row.r2_key, URL_SECONDS), pages: row.page_count };
}

/** Where this student stopped in a note, on whichever device (RLS: own rows only). */
export async function stoppedAt(noteId: string): Promise<{ page: number; part: number; at: string } | null> {
  const { data } = await (await createClient()).from("note_positions").select("page, part, at:updated_at").eq("note_id", noteId).maybeSingle();
  return data;
}

/** "3 pages" per listed note. Page counts only: titles are already public in the catalogue, content never is. */
export async function notesMeta(items: NoteItem[]): Promise<Map<NoteItem, string>> {
  if (!items.length) return new Map();
  const { data } = await createAdminClient().from("notes").select("id, page_count").in("id", items.slice(0, 300).map((i) => i.id));
  const pages = new Map((data ?? []).map((x) => [x.id as string, x.page_count as number | null]));
  return new Map(items.map((i) => { const p = pages.get(i.id); return [i, p ? plural(p, "page") : ""]; }));
}

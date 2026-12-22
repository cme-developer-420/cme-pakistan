import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Exists, r2Get, r2Put, r2SignedUrl } from "@/lib/r2";
import { slicePdf } from "@/lib/pdf";
import { getCatalog, type NoteItem } from "@/lib/student/catalog";
import { requireViewer, type Viewer } from "@/lib/auth/session";
import { isTestTitle, seesTest } from "@/lib/student/test-content";

const URL_SECONDS = 300; // short-lived; the viewer reloads the page to get a fresh one

export type Readable =
  | { state: "open"; kind: "lecture" | "revision" | "textbook"; id: string; title: string; topicId: string | null; url: string; pages: number | null; pageFrom: number }
  | { state: "locked"; kind: string; id: string; title: string }
  | { state: "missing" };

/**
 * Lecture/revision note. Access is decided by RLS on the student's own client (free preview or paid);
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
  if (isTestTitle(row.title) && !seesTest((await requireViewer()).email)) return { state: "missing" };
  if (!allowed) return { state: "locked", kind: row.kind, id: row.id, title: row.title };
  return { state: "open", kind: row.kind, id: row.id, title: row.title, topicId: row.topic_id, url: await r2SignedUrl(row.r2_key, URL_SECONDS), pages: row.page_count, pageFrom: 1 };
}

/**
 * Textbook notes for ONE topic: only the page range ticked for that topic. The server cuts that range into
 * its own file (cached under derived/<chapter>/) so the browser never receives a URL to the whole chapter.
 */
export async function openChapterForTopic(viewer: Viewer, chapterId: string, topicId: string): Promise<Readable> {
  if (!/^[0-9a-f-]{36}$/.test(chapterId) || !/^[0-9a-f-]{36}$/.test(topicId)) return { state: "missing" };
  const db = createAdminClient();
  const [{ data: ch }, { data: tick }] = await Promise.all([
    db.from("textbook_chapters").select("id, title, r2_key, status, updated_at").eq("id", chapterId).maybeSingle(),
    db.from("chapter_topics").select("page_from, page_to").eq("chapter_id", chapterId).eq("topic_id", topicId).maybeSingle(),
  ]);
  if (!ch || ch.status !== "published" || !ch.r2_key || !tick || (isTestTitle(ch.title) && !seesTest(viewer.email))) return { state: "missing" };
  if (viewer.plan === "free") return { state: "locked", kind: "textbook", id: ch.id, title: ch.title };
  const version = new Date(ch.updated_at).getTime();
  const key = `derived/${ch.id}/${topicId}-${tick.page_from}-${tick.page_to}-${version}.pdf`;
  if (!(await r2Exists(key))) await r2Put(key, await slicePdf(await r2Get(ch.r2_key), tick.page_from, tick.page_to), "application/pdf");
  return { state: "open", kind: "textbook", id: ch.id, title: ch.title, topicId, url: await r2SignedUrl(key, URL_SECONDS), pages: tick.page_to - tick.page_from + 1, pageFrom: tick.page_from };
}

/** Everything of one kind for a topic (used by the notes panel inside Tutor mode). */
export async function topicItems(topicId: string, kind: "lecture" | "textbook") {
  return (await getCatalog()).notes.filter((r) => r.topic_id === topicId && r.kind === kind);
}

/** "3 pages" / "pages 2–3" per listed note. Page counts only: titles are already public in the catalogue, content never is. */
export async function notesMeta(items: NoteItem[]): Promise<Map<NoteItem, string>> {
  const db = createAdminClient();
  const ids = (textbook: boolean) => [...new Set(items.filter((i) => (i.kind === "textbook") === textbook).map((i) => i.id))].slice(0, 300);
  const [n, c] = await Promise.all([
    ids(false).length ? db.from("notes").select("id, page_count").in("id", ids(false)) : { data: [] },
    ids(true).length ? db.from("chapter_topics").select("chapter_id, topic_id, page_from, page_to").in("chapter_id", ids(true)) : { data: [] },
  ]);
  const pages = new Map((n.data ?? []).map((x) => [x.id as string, x.page_count as number | null]));
  const range = new Map((c.data ?? []).map((x) => [`${x.chapter_id}:${x.topic_id}`, x.page_from === x.page_to ? `page ${x.page_from}` : `pages ${x.page_from}–${x.page_to}`]));
  const text = (i: NoteItem) => { const p = pages.get(i.id); return i.kind === "textbook" ? range.get(`${i.id}:${i.topic_id}`) ?? "" : p ? `${p} ${p === 1 ? "page" : "pages"}` : ""; };
  return new Map(items.map((i) => [i, text(i)]));
}

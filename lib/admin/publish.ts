import { createAdminClient } from "@/lib/supabase/admin";
import { after } from "next/server";
import { MCQ_PICTURES } from "@/lib/admin/images";
import { r2Configured, r2Delete, r2Get, r2Put } from "@/lib/r2";
import { byPage, readPdf, type PdfInfo } from "@/lib/pdf";
import { indexSource } from "@/lib/ai/chunks";

type Opt = { label: string; text: string; explanation: string; is_correct: boolean };

/** How many of `n` waiting items the publisher must have opened before all of them go in one press: a tenth, and at least 3. */
export const mustOpen = (n: number) => Math.min(n, Math.max(3, Math.ceil(n * 0.1)));

/** Which of these this person has opened to check. */
export async function openedBy(person: string, ids: string[]): Promise<Set<string>> {
  const db = createAdminClient(), seen = new Set<string>();
  for (let i = 0; i < ids.length; i += 150) { // a longer list does not fit in one address
    const { data } = await db.from("audit_log").select("target_id").eq("actor_id", person).eq("action", "review.opened").in("target_id", ids.slice(i, i + 150));
    for (const x of data ?? []) seen.add(x.target_id);
  }
  return seen;
}

/** A change that is sent again takes the place of the one still waiting: a question or a note never stands twice in the list.
 *  `make` gets what was waiting and gives what waits now. Files that are no longer named go. */
export async function replaceChange(kind: "mcq" | "note", target: string, author: string, make: (was: Record<string, unknown>) => Record<string, unknown>): Promise<string | null> {
  const db = createAdminClient(), failed = "Could not save the change.";
  const { data: old, error } = await db.from("content_edits").select("id, payload").eq("target_kind", kind).eq("target_id", target).eq("status", "waiting_for_checking").order("created_at");
  if (error) return failed;
  const payload = make(Object.assign({}, ...old.map((e) => e.payload))), last = old.at(-1);
  const keep = payload.file && payload.file === last?.payload.file ? last!.id : null; // a PDF still on its way is finished on the row that named it
  const saved = keep ? await db.from("content_edits").update({ payload, author_id: author }).eq("id", keep)
    : await db.from("content_edits").insert({ target_kind: kind, target_id: target, author_id: author, status: "waiting_for_checking", payload });
  if (saved.error) return failed;
  const gone = old.filter((e) => e.id !== keep).map((e) => e.id);
  if (gone.length) await db.from("content_edits").delete().in("id", gone);
  const used = new Set(Object.values(payload)), files = new Set(old.flatMap((e) => [e.payload.r2_key, e.payload.new_image_key, e.payload.new_explanation_image_key]));
  for (const file of files) if (file && !used.has(file) && r2Configured()) await r2Delete(file as string);
  return null;
}

/** Apply an approved edit to the live row (called only after the reviewer check). */
export async function applyEdit(editId: string, reviewerId: string): Promise<string | null> {
  const db = createAdminClient();
  const { data: e } = await db.from("content_edits").select("*").eq("id", editId).single();
  if (!e || e.status !== "waiting_for_checking") return "This change is no longer waiting.";
  if ((e.payload as NoteChange).file) return "The new PDF of this change is still being read. Try again in a minute.";
  // Marking the edit published FIRST lets the database enforce who may publish it (own work: superadmin only).
  const { error: pubErr } = await db.from("content_edits").update({ status: "published", reviewer_id: reviewerId }).eq("id", editId);
  if (pubErr) return pubErr.message.includes("different reviewer") ? "You wrote this change, so someone else must publish it." : "Could not publish.";
  const p = e.payload as Record<string, unknown>;

  if (e.target_kind === "mcq") {
    const { data: cur } = await db.from("mcqs").select("image_r2_key, explanation_image_r2_key, content_version").eq("id", e.target_id).single();
    const picture = Object.fromEntries(MCQ_PICTURES.map(([f, col]) => [col, (p[`new_${f}_key`] as string | null) ?? (p[`remove_${f}`] ? null : cur?.[col] ?? null)]));
    await db.from("mcqs").update({
      topic_id: p.topic_id, stem: p.stem, difficulty: p.difficulty, source_tag: p.source_tag, key_point: p.key_point, ...picture,
      content_version: (cur?.content_version ?? 1) + 1, reviewer_id: reviewerId,
    }).eq("id", e.target_id);
    const opts = p.options as Opt[];
    await db.from("mcq_options").delete().eq("mcq_id", e.target_id).not("label", "in", `(${opts.map((o) => o.label).join(",")})`);
    await db.from("mcq_options").update({ is_correct: false }).eq("mcq_id", e.target_id);
    await db.from("mcq_options").upsert(opts.map((o, i) => ({ ...o, mcq_id: e.target_id, position: i })), { onConflict: "mcq_id,label" });
    for (const [, col] of MCQ_PICTURES) if (cur?.[col] && cur[col] !== picture[col] && r2Configured()) await r2Delete(cur[col]); // replaced picture: old object deleted
  } else if (e.target_kind === "note") return applyNote(e.target_id, p as NoteChange, reviewerId);
  return null;
}

/** `file` names a PDF that is still on its way (content/files.ts puts it in place of `file` once it was read). Only what changes is in it, so two changes to the same note never undo each other. */
export type NoteChange = { title?: string; kind?: "master" | "revision"; topic_id?: string; r2_key?: string; page_count?: number; extracted_text?: string; file?: string };

/** Stores the PDF of a note, laid out for reading page by page when that is possible, and gives its key. A small file comes in one piece anyway. The end of the name says so: -p and the length. */
export async function storeNote(id: string, bytes: Uint8Array, info: PdfInfo): Promise<string> {
  const laid = info.ok && bytes.length > 262_144 ? await byPage(bytes, info) : null, key = `notes/${id}-v${Date.now()}${laid ? `-p${laid.length}` : ""}.pdf`;
  await r2Put(key, laid ?? bytes, "application/pdf"); return key;
}

/** Notes stored before that: a few each night get the same layout. Students notice nothing, the version of the note stays, and the file it had goes one night later, when nobody can still be reading from it. */
export async function layNotes(): Promise<number> {
  const db = createAdminClient(), kind = "note_pages", from = Date.now(); let n = 0;
  const { data: log } = await db.from("ops_log").select("created_at, detail").eq("kind", kind), done = (log ?? []) as { created_at: string; detail: { old: string; key: string | null } }[];
  for (const { created_at, detail } of done) if (detail.key && Date.parse(created_at) < from - 12 * 3_600_000 && !(await db.from("notes").select("id", { count: "exact", head: true }).eq("r2_key", detail.old)).count) await r2Delete(detail.old);
  const { data: rows, error } = await db.from("notes").select("id, r2_key").not("r2_key", "is", null).not("r2_key", "like", "%-p%.pdf").eq("text_status", "ready").neq("status", "removed").order("published_at", { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);
  for (const { id, r2_key: old } of rows ?? []) {
    if (done.some((x) => x.detail.old === old)) continue; if (Date.now() - from > 60_000) break;
    const bytes = await r2Get(old), made = await storeNote(id, bytes, await readPdf(bytes)), laid = /-p\d+\.pdf$/.test(made);
    const { data: kept } = laid ? await db.from("notes").update({ r2_key: made }).eq("id", id).eq("r2_key", old).select("id") : { data: null };
    if (!kept?.length) await r2Delete(made); // this file is better left as it is, or the team changed it in the meantime
    if (!laid || kept?.length) await db.from("ops_log").insert({ kind, ok: true, detail: { note: id, old, key: laid ? made : null } });
    if (kept?.length) n++;
  }
  return n;
}

/** Writes a change to a note and lets everything that depends on it follow: the old file goes, its flashcards move with it,
 *  and the AI passages are rebuilt for the new version (the nightly clean-up retries a failure). */
export async function applyNote(id: string, change: NoteChange, reviewerId?: string): Promise<string | null> {
  const db = createAdminClient(), { data: cur } = await db.from("notes").select("r2_key, content_version").eq("id", id).single();
  if (!cur) return "These notes no longer exist.";
  const { title, kind, topic_id, r2_key, page_count, extracted_text } = change;
  const { error } = await db.from("notes").update({
    ...(title && { title }), ...(kind && { kind }), ...(topic_id && { topic_id }),
    ...(r2_key && { r2_key, page_count, extracted_text, text_status: "ready", text_error: null }), ...(reviewerId && { reviewer_id: reviewerId }), content_version: cur.content_version + 1,
  }).eq("id", id);
  if (error) return error.code === "23503" ? "The topic of this change no longer exists." : "Could not save. Nothing was changed.";
  if (r2_key && cur.r2_key && cur.r2_key !== r2_key && r2Configured()) await r2Delete(cur.r2_key);
  if (topic_id) await db.from("flashcards").update({ topic_id }).eq("note_id", id);
  after(() => indexSource(id).catch(() => null)); // reading thousands of words again takes seconds: nobody waits for it
  return null;
}

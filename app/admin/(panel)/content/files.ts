"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { indexSource } from "@/lib/ai/chunks";
import { applyNote, type NoteChange } from "@/lib/admin/publish";
import { dropParts, fileFrom, joinParts, partsIn, refFrom, type Ref } from "@/lib/admin/parts";
import { readPdf } from "@/lib/pdf";
import { purgeFile } from "@/lib/admin/purge";
import { r2Configured, r2Delete, r2Get, r2Put } from "@/lib/r2";
import { audit } from "@/lib/audit";

export type FileMsg = { error?: string };
const NOT_SET = "File storage (R2) is not set up yet, so files cannot be saved. Please tell Faizan.", UUID = /^[0-9a-f-]{36}$/;

/** Title, kind and the one topic of a note, checked. */
async function detailsFrom(fd: FormData): Promise<{ error: string } | { title: string; kind: "master" | "revision"; topic_id: string }> {
  const title = String(fd.get("title") ?? "").trim(), kind = String(fd.get("kind")), topic = String(fd.get("topic"));
  if (!title || title.length > 200) return { error: "Please type a title (up to 200 letters)." };
  if (kind !== "master" && kind !== "revision") return { error: "Choose Master Notes or Revision Notes." };
  const { data } = UUID.test(topic) ? await createAdminClient().from("topics").select("id").eq("id", topic).maybeSingle() : { data: null };
  return data ? { title, kind, topic_id: data.id } : { error: "Choose the topic these notes belong to." };
}

async function pdfFrom(fd: FormData, owner: string) {
  const f = await fileFrom(fd, "file", owner);
  if (!f) return null;
  const bytes = new Uint8Array(await f.arrayBuffer());
  return { bytes, info: await readPdf(bytes) };
}

/** New Master or Revision note: one PDF for one topic. A big PDF is still on its way: the note is there at once and `fileArrived` finishes it. */
export async function createNote(_: FileMsg, fd: FormData): Promise<FileMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  if (!r2Configured()) return { error: NOT_SET };
  const d = await detailsFrom(fd);
  if ("error" in d) return d;
  const ref = partsIn(fd, "file");
  if (ref) {
    const { error } = await createAdminClient().from("notes").insert({ id: ref.id, ...d, author_id: me.id });
    if (error) return { error: "Could not save the notes." };
    await audit(me.id, "note.created", "notes", ref.id, { kind: d.kind, topic_id: d.topic_id });
    redirect(`/admin/content/notes/${ref.id}`);
  }
  const up = await pdfFrom(fd, me.id);
  if (!up) return { error: "Please choose a PDF file." };
  const id = randomUUID(), key = `notes/${id}.pdf`;
  await r2Put(key, up.bytes, "application/pdf");
  const { error } = await createAdminClient().from("notes").insert({
    id, ...d, r2_key: key, page_count: up.info.pageCount || null,
    extracted_text: up.info.ok ? up.info.text : null, text_status: up.info.ok ? "ready" : "failed", text_error: up.info.error ?? null,
    author_id: me.id, status: fd.get("intent") === "submit" && up.info.ok ? "waiting_for_checking" : "draft",
  });
  if (error) { await r2Delete(key); return { error: "Could not save the notes." }; }
  await audit(me.id, "note.created", "notes", id, { kind: d.kind, topic_id: d.topic_id });
  redirect(`/admin/content/notes/${id}`);
}

/** Edit a note: title, kind, topic, and a new PDF when one is chosen. A draft changes now; what students (could) see
 *  changes only after it was checked and published. */
export async function saveNote(_: FileMsg, fd: FormData): Promise<FileMsg> {
  const me = await requireAdmin(["author", "superadmin"]), id = String(fd.get("id"));
  if (!UUID.test(id)) return { error: "Not found." };
  const db = createAdminClient(), { data: cur } = await db.from("notes").select("status, title, kind, topic_id").eq("id", id).maybeSingle();
  if (!cur) return { error: "Not found." };
  if (!["draft", "published", "hidden"].includes(cur.status)) return { error: "Take these notes back to draft first." };
  const d = await detailsFrom(fd);
  if ("error" in d) return d;
  const change: NoteChange = { ...(d.title !== cur.title && { title: d.title }), ...(d.kind !== cur.kind && { kind: d.kind }), ...(d.topic_id !== cur.topic_id && { topic_id: d.topic_id }) };
  const ref = partsIn(fd, "file"), up = ref ? null : await pdfFrom(fd, me.id);
  if ((ref || up) && !r2Configured()) return { error: NOT_SET };
  if (ref && cur.status !== "draft") change.file = ref.id;
  if (up) {
    if (!up.info.ok) return { error: up.info.error ?? "Unreadable PDF." };
    const key = `notes/${id}-v${Date.now()}.pdf`;
    await r2Put(key, up.bytes, "application/pdf");
    Object.assign(change, { r2_key: key, page_count: up.info.pageCount, extracted_text: up.info.text });
  }
  if (!ref && !Object.keys(change).length) return { error: "Nothing was changed." };
  const failed = cur.status === "draft" ? (Object.keys(change).length ? await applyNote(id, change) : null) ?? (ref && (await db.from("notes").update({ text_status: "preparing", text_error: null }).eq("id", id).eq("status", "draft")).error ? "Could not save the change." : null)
    : (await db.from("content_edits").insert({ target_kind: "note", target_id: id, author_id: me.id, payload: change })).error && "Could not save the change.";
  if (failed) { if (change.r2_key) await r2Delete(change.r2_key); return { error: failed }; }
  await audit(me.id, cur.status === "draft" ? "note.changed" : "note.change_sent", "notes", id, { title: d.title, kind: d.kind, topic_id: d.topic_id, new_file: !!ref || !!change.r2_key });
  revalidatePath("/admin/content", "layout");
  redirect(`/admin/content/notes/${id}?saved=${cur.status === "draft" ? "now" : "check"}`);
}

/** The browser says that every part of a big PDF is here. Joining, reading and storing it takes seconds, so it runs after the
 *  answer; until then the note stays a draft that says "Preparing". "wait": the form that belongs to the file is not saved yet. */
export async function fileArrived(note: string, file: unknown, submit: boolean): Promise<"ok" | "wait"> {
  const me = await requireAdmin(["author", "superadmin"]), ref = refFrom(file), db = createAdminClient();
  if (!ref || !UUID.test(note) || !r2Configured()) return "wait";
  const [{ data: row }, { data: edit }] = await Promise.all([db.from("notes").select("id").eq("id", note).eq("status", "draft").eq("text_status", "preparing").maybeSingle(),
    db.from("content_edits").select("id").eq("target_kind", "note").eq("target_id", note).eq("status", "waiting_for_checking").eq("payload->>file", ref.id).maybeSingle()]);
  if (!row && !edit) return "wait";
  after(() => prepare(me.id, note, ref, edit?.id ?? null, submit));
  return "ok";
}

async function prepare(owner: string, note: string, ref: Ref, edit: string | null, submit: boolean) {
  const db = createAdminClient(), ms: Record<string, number> = {}; let last = Date.now(), key: string | null = null, problem: string | null = null;
  const took = (step: string) => { ms[step] = Date.now() - last; last = Date.now(); };
  try {
    const bytes = await joinParts(owner, ref); took("join");
    if (!bytes) throw new Error("The PDF did not arrive in full. Please choose it again.");
    const info = await readPdf(bytes); took("read");
    if (!info.ok) problem = info.error ?? "Unreadable PDF.";
    const { data: now } = await db.from("notes").select("r2_key").eq("id", note).single();
    if (info.ok || !now?.r2_key) { await r2Put((key = `notes/${note}-v${Date.now()}.pdf`), bytes, "application/pdf"); took("store"); }
    const file = { r2_key: key ?? undefined, page_count: info.pageCount || undefined, extracted_text: info.text };
    if (edit) {
      const { data: e } = await db.from("content_edits").select("payload").eq("id", edit).single(), { file: _done, ...rest } = (e?.payload ?? {}) as NoteChange;
      const { data: kept } = await db.from("content_edits").update(problem ? { status: "sent_back", review_note: problem } : { payload: { ...rest, ...file } }).eq("id", edit).eq("status", "waiting_for_checking").select("id");
      if (key && (problem || !kept?.length)) await r2Delete(key);
    } else if (now?.r2_key) { // a draft gets another PDF: the old one stays until the new one is good
      if (problem) await db.from("notes").update({ text_status: "ready", text_error: `The new PDF was not used. ${problem}` }).eq("id", note).eq("text_status", "preparing").not("extracted_text", "is", null);
      else if (await applyNote(note, file)) await r2Delete(key!);
      if (problem) await db.from("notes").update({ text_status: "failed", text_error: problem }).eq("id", note).eq("text_status", "preparing");
    } else {
      const { data: kept } = await db.from("notes").update({ r2_key: key, page_count: info.pageCount || null, extracted_text: info.ok ? info.text : null, text_status: info.ok ? "ready" : "failed", text_error: problem,
        ...(submit && info.ok && { status: "waiting_for_checking" }) }).eq("id", note).eq("status", "draft").eq("text_status", "preparing").select("id");
      if (!kept?.length) await r2Delete(key!); // deleted in the meantime
    }
    took("save");
    await dropParts(owner, ref).catch(() => null); took("tidy"); // the nightly clean-up takes what is left
  } catch (e) {
    problem = e instanceof Error && e.message.startsWith("The PDF") ? e.message : "The PDF could not be prepared. Please choose it again.";
    if (edit) await db.from("content_edits").update({ status: "sent_back", review_note: problem }).eq("id", edit).eq("status", "waiting_for_checking");
    else await db.from("notes").update({ text_status: "failed", text_error: problem }).eq("id", note).eq("text_status", "preparing");
  }
  await db.from("ops_log").insert({ kind: "note_file", ok: !problem, detail: { note, parts: ref.n, ms, ...(problem && { problem }) } });
}

/** Re-run text extraction from the stored file ("Failed, try again"). */
export async function retryFile(fd: FormData) {
  await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id")), db = createAdminClient();
  const { data: row } = await db.from("notes").select("r2_key").eq("id", id).single();
  if (!row?.r2_key || !r2Configured()) return;
  const info = await readPdf(await r2Get(row.r2_key));
  await db.from("notes").update({ page_count: info.pageCount || null, extracted_text: info.ok ? info.text : null, text_status: info.ok ? "ready" : "failed", text_error: info.error ?? null }).eq("id", id);
  await indexSource(id).catch(() => null);
  revalidatePath("/admin/content", "layout");
}

/** Send, take back, hide, show, remove, restore, delete for good. The AI passages follow every step. */
export async function fileLifecycle(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id")), op = String(fd.get("op")), db = createAdminClient();
  const { data: row } = await db.from("notes").select("status, text_status, published_at").eq("id", id).maybeSingle();
  if (!row) return;
  const next: Record<string, [string[], string]> = {
    submit: [row.text_status === "ready" ? ["draft"] : [], "waiting_for_checking"], recall: [["waiting_for_checking"], "draft"],
    hide: [["published"], "hidden"], unhide: [["hidden"], "published"],
    remove: [["draft", "waiting_for_checking", "published", "hidden"], "removed"], restore: [["removed"], row.published_at ? "hidden" : "draft"],
  };
  if (op === "purge") {
    if (r2Configured() && (await purgeFile(id))) await audit(me.id, "file.purged", "notes", id);
  } else if (next[op]?.[0].includes(row.status)) {
    await db.from("notes").update({ status: next[op][1] }).eq("id", id);
    if (next[op][1] === "published") after(() => indexSource(id).catch(() => null)); // rebuilt in the background
    else await indexSource(id).catch(() => null); // its passages go
    await audit(me.id, `note.${op}`, "notes", id);
  }
  revalidatePath("/admin/content", "layout");
}

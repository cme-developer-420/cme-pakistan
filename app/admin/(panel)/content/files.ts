"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { readPdf } from "@/lib/pdf";
import { purgeFile } from "@/lib/admin/purge";
import { r2Configured, r2Delete, r2Get, r2Put } from "@/lib/r2";
import { audit } from "@/lib/audit";

export type FileMsg = { error?: string };
const NOT_SET = "File storage (R2) is not set up yet, so files cannot be saved. Please tell Faizan.";

async function pdfFrom(fd: FormData) {
  const f = fd.get("file");
  if (!(f instanceof File) || f.size === 0) return { error: "Please choose a PDF file." } as const;
  const bytes = new Uint8Array(await f.arrayBuffer());
  return { bytes, info: await readPdf(bytes) } as const;
}

/** New lecture / revision note (a separate PDF per topic). */
export async function createNote(_: FileMsg, fd: FormData): Promise<FileMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  if (!r2Configured()) return { error: NOT_SET };
  const kind = fd.get("kind") === "revision" ? "revision" : "lecture";
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return { error: "Please type a title." };
  const label = String(fd.get("topic") ?? "").trim();
  const topic = (await topicOptions()).find((t) => t.label === label);
  if (kind === "lecture" && !topic) return { error: "Lecture notes belong to one topic — please pick it from the list." };
  if (label && !topic) return { error: "Please pick the topic from the list." };
  const up = await pdfFrom(fd);
  if ("error" in up) return { error: up.error };
  const id = randomUUID(), key = `notes/${id}.pdf`;
  await r2Put(key, up.bytes, "application/pdf");
  const { error } = await createAdminClient().from("notes").insert({
    id, kind, title, topic_id: topic?.id ?? null, r2_key: key, page_count: up.info.pageCount || null,
    extracted_text: up.info.ok ? up.info.text : null, text_status: up.info.ok ? "ready" : "failed", text_error: up.info.error ?? null,
    author_id: me.id, status: fd.get("intent") === "submit" && up.info.ok ? "waiting_for_checking" : "draft",
  });
  if (error) { await r2Delete(key); return { error: "Could not save the notes." }; }
  await audit(me.id, "note.created", "notes", id);
  redirect(`/admin/content/notes/${id}`);
}

/** Textbook chapter: uploaded ONCE, ticked to topics with a page range per topic. */
export async function createChapter(_: FileMsg, fd: FormData): Promise<FileMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  if (!r2Configured()) return { error: NOT_SET };
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return { error: "Please type the chapter title." };
  const up = await pdfFrom(fd);
  if ("error" in up) return { error: up.error };
  const topics = await topicOptions();
  const labels = fd.getAll("tt_label").map(String), froms = fd.getAll("tt_from").map(Number), tos = fd.getAll("tt_to").map(Number);
  const ticks: { topic_id: string; page_from: number; page_to: number }[] = [];
  for (let i = 0; i < labels.length; i++) {
    if (!labels[i].trim()) continue;
    const t = topics.find((x) => x.label === labels[i].trim());
    if (!t) return { error: `“${labels[i]}” is not a topic. Pick topics from the list.` };
    if (!Number.isInteger(froms[i]) || !Number.isInteger(tos[i]) || froms[i] < 1 || tos[i] < froms[i]) return { error: `Check the page numbers for “${t.label.split(" › ").pop()}”.` };
    if (up.info.pageCount && tos[i] > up.info.pageCount) return { error: `The PDF has only ${up.info.pageCount} pages; “${t.label.split(" › ").pop()}” goes up to page ${tos[i]}.` };
    if (ticks.some((x) => x.topic_id === t.id)) return { error: "A topic was ticked twice." };
    ticks.push({ topic_id: t.id, page_from: froms[i], page_to: tos[i] });
  }
  const id = randomUUID(), key = `chapters/${id}.pdf`;
  await r2Put(key, up.bytes, "application/pdf");
  const db = createAdminClient();
  const { error } = await db.from("textbook_chapters").insert({
    id, title, r2_key: key, page_count: up.info.pageCount || null, extracted_text: up.info.ok ? up.info.text : null,
    text_status: up.info.ok ? "ready" : "failed", text_error: up.info.error ?? null, author_id: me.id,
    status: fd.get("intent") === "submit" && up.info.ok && ticks.length ? "waiting_for_checking" : "draft",
  });
  if (error) { await r2Delete(key); return { error: "Could not save the chapter." }; }
  if (ticks.length) await db.from("chapter_topics").insert(ticks.map((t) => ({ ...t, chapter_id: id })));
  await audit(me.id, "chapter.created", "textbook_chapters", id, { topics: ticks.length });
  redirect(`/admin/content/chapters/${id}`);
}

/** Re-run text extraction from the stored file ("Failed — try again"). */
export async function retryFile(fd: FormData) {
  await requireAdmin(["author", "superadmin"]);
  const table = fd.get("table") === "chapters" ? "textbook_chapters" : "notes";
  const id = String(fd.get("id"));
  const db = createAdminClient();
  const { data: row } = await db.from(table).select("r2_key").eq("id", id).single();
  if (!row?.r2_key || !r2Configured()) return;
  const info = await readPdf(await r2Get(row.r2_key));
  await db.from(table).update({ page_count: info.pageCount || null, extracted_text: info.ok ? info.text : null, text_status: info.ok ? "ready" : "failed", text_error: info.error ?? null }).eq("id", id);
  revalidatePath("/admin/content", "layout");
}

/** Replace the file: draft -> swap now (old object deleted); published -> new version waits for checking. */
export async function replaceFile(_: FileMsg, fd: FormData): Promise<FileMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  if (!r2Configured()) return { error: NOT_SET };
  const table = fd.get("table") === "chapters" ? "textbook_chapters" : "notes";
  const id = String(fd.get("id"));
  const db = createAdminClient();
  const { data: cur } = await db.from(table).select("status, r2_key").eq("id", id).single();
  if (!cur) return { error: "Not found." };
  const up = await pdfFrom(fd);
  if ("error" in up) return { error: up.error };
  if (!up.info.ok) return { error: up.info.error ?? "Unreadable PDF." };
  const key = `${table === "notes" ? "notes" : "chapters"}/${id}-v${Date.now()}.pdf`;
  await r2Put(key, up.bytes, "application/pdf");
  const fields = { r2_key: key, page_count: up.info.pageCount, extracted_text: up.info.text, text_status: "ready", text_error: null };
  if (cur.status === "draft") {
    const { error } = await db.from(table).update(fields).eq("id", id);
    if (error) { await r2Delete(key); return { error: "Could not replace the file. Nothing was changed." }; }
    if (cur.r2_key) await r2Delete(cur.r2_key);
    if (table === "textbook_chapters") await purgeDerived(id);
  } else if (cur.status === "published" || cur.status === "hidden") {
    const { error } = await db.from("content_edits").insert({ target_kind: table === "notes" ? "note" : "chapter", target_id: id, author_id: me.id, payload: { ...fields, title: String(fd.get("title") ?? "") || undefined } });
    if (error) { await r2Delete(key); return { error: "Could not save the change." }; }
  } else { await r2Delete(key); return { error: "This item cannot be changed right now." }; }
  await audit(me.id, "file.replaced", table, id);
  redirect(`/admin/content/${table === "notes" ? "notes" : "chapters"}/${id}?saved=1`);
}

async function purgeDerived(chapterId: string) {
  const { r2DeletePrefix } = await import("@/lib/r2");
  await r2DeletePrefix(`derived/${chapterId}/`);
}

export async function fileLifecycle(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]);
  const table = fd.get("table") === "chapters" ? "textbook_chapters" : "notes";
  const id = String(fd.get("id")), op = String(fd.get("op"));
  const db = createAdminClient();
  const { data: row } = await db.from(table).select("status").eq("id", id).single();
  if (!row) return;
  const next: Record<string, [string[], string]> = {
    hide: [["published"], "hidden"], unhide: [["hidden"], "published"],
    remove: [["draft", "waiting_for_checking", "published", "hidden"], "removed"], restore: [["removed"], "hidden"], recall: [["waiting_for_checking"], "draft"],
  };
  if (op === "submit" && row.status === "draft") {
    const { data: full } = await db.from(table).select("text_status").eq("id", id).single();
    if (full?.text_status === "ready") await db.from(table).update({ status: "waiting_for_checking" }).eq("id", id);
  } else if (op === "purge") {
    if (r2Configured() && (await purgeFile(table, id))) await audit(me.id, "file.purged", table, id);
  } else if (next[op] && next[op][0].includes(row.status)) {
    await db.from(table).update({ status: next[op][1] }).eq("id", id);
  }
  revalidatePath("/admin/content", "layout");
}

/** Change which topics a chapter is ticked to / page ranges. Published chapters: goes through checking. */
export async function saveTicks(_: FileMsg, fd: FormData): Promise<FileMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id"));
  const db = createAdminClient();
  const { data: ch } = await db.from("textbook_chapters").select("status, page_count").eq("id", id).single();
  if (!ch) return { error: "Not found." };
  const topics = await topicOptions();
  const labels = fd.getAll("tt_label").map(String), froms = fd.getAll("tt_from").map(Number), tos = fd.getAll("tt_to").map(Number);
  const ticks: { topic_id: string; page_from: number; page_to: number }[] = [];
  for (let i = 0; i < labels.length; i++) {
    if (!labels[i].trim()) continue;
    const t = topics.find((x) => x.label === labels[i].trim());
    if (!t) return { error: `“${labels[i]}” is not a topic. Pick topics from the list.` };
    if (!Number.isInteger(froms[i]) || !Number.isInteger(tos[i]) || froms[i] < 1 || tos[i] < froms[i]) return { error: "Check the page numbers." };
    if (ch.page_count && tos[i] > ch.page_count) return { error: `The PDF has only ${ch.page_count} pages.` };
    if (ticks.some((x) => x.topic_id === t.id)) return { error: "A topic was ticked twice." };
    ticks.push({ topic_id: t.id, page_from: froms[i], page_to: tos[i] });
  }
  if (ch.status === "draft") {
    await db.from("chapter_topics").delete().eq("chapter_id", id);
    if (ticks.length) await db.from("chapter_topics").insert(ticks.map((t) => ({ ...t, chapter_id: id })));
    if (ch.status === "draft") await purgeDerived(id);
  } else if (ch.status === "published" || ch.status === "hidden") {
    await db.from("content_edits").insert({ target_kind: "chapter", target_id: id, author_id: me.id, payload: { ticks } });
  } else return { error: "This chapter cannot be changed right now." };
  await audit(me.id, "chapter.ticks_saved", "textbook_chapters", id, { topics: ticks.length });
  redirect(`/admin/content/chapters/${id}?saved=1`);
}

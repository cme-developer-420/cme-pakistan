"use server";

import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";

export type OwnNote = { id: string; body: string; quote: string | null; at: string };
export type OwnHighlight = { id: string; text: string; at: string };
type Saved<T> = { item?: T; error?: string };

const UUID = /^[0-9a-f-]{36}$/;
const PAID = "Notes and highlights are part of the paid plans.", FAILED = "That was not saved. Please try again.";

/** My notes: private, attached to a topic. Paid to write; whatever was written stays readable and removable after expiry. */
export async function addOwnNote(topicId: string, body: string, quote: string | null): Promise<Saved<OwnNote>> {
  const v = await requireViewer(), text = String(body).trim().slice(0, 5000), q = quote ? String(quote).trim().slice(0, 2000) : null;
  if (v.plan === "free") return { error: PAID };
  if (!text) return { error: "Write something first." };
  if (!UUID.test(topicId) || !(await getCatalog()).topics.some((t) => t.id === topicId)) return { error: FAILED };
  const { data } = await createAdminClient().from("own_notes").insert({ student_id: v.id, topic_id: topicId, body: text, quote: q }).select("id,updated_at").single();
  return data ? { item: { id: data.id, body: text, quote: q, at: data.updated_at } } : { error: FAILED };
}

export async function editOwnNote(id: string, body: string): Promise<Saved<{ at: string }>> {
  const v = await requireViewer(), text = String(body).trim().slice(0, 5000), at = new Date().toISOString();
  if (v.plan === "free") return { error: PAID };
  if (!text || !UUID.test(id)) return { error: "Write something first." };
  const { data } = await createAdminClient().from("own_notes").update({ body: text, updated_at: at }).eq("id", id).eq("student_id", v.id).select("id");
  return data?.length ? { item: { at } } : { error: FAILED };
}

/** A line of a note or chapter page. The student must be able to open that file (RLS and plan decide). */
export async function addHighlight(source: string, selected: string): Promise<Saved<OwnHighlight>> {
  const v = await requireViewer(), [kind, id] = String(source).split(":"), text = String(selected).replace(/\s+/g, " ").trim().slice(0, 2000);
  if (v.plan === "free") return { error: PAID };
  if (text.length < 3 || !UUID.test(id ?? "") || (kind !== "note" && kind !== "chapter")) return { error: FAILED };
  const { data: open } = await (await createClient()).from(kind === "note" ? "notes" : "textbook_chapters").select("id").eq("id", id).maybeSingle();
  if (!open) return { error: "This page is not open on your plan." };
  const { data } = await createAdminClient().from("highlights").insert({ student_id: v.id, [kind === "note" ? "note_id" : "chapter_id"]: id, selected_text: text }).select("id,created_at").single();
  return data ? { item: { id: data.id, text, at: data.created_at } } : { error: FAILED };
}

export async function removeOwn(kind: "note" | "highlight", id: string): Promise<{ ok: boolean }> {
  const v = await requireViewer();
  if (!UUID.test(id)) return { ok: false };
  const { error } = await createAdminClient().from(kind === "note" ? "own_notes" : "highlights").delete().eq("id", id).eq("student_id", v.id);
  return { ok: !error };
}

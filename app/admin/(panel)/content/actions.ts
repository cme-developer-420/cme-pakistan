"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

const UUID = /^[0-9a-f-]{36}$/;

export type Msg = { ok?: string; error?: string };

/* Years, blocks, modules and subjects are fixed (Faizan, 24 Dec 2026): nothing here writes to them. The team works with topics only. */

/** Add a topic at the end of a subject, or change the name of one and whether students see it. */
export async function saveTopic(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id") ?? ""), subject = String(fd.get("subject_id") ?? "");
  const title = String(fd.get("title") ?? "").trim();
  if (!title || title.length > 200) return { error: "Please type a name (up to 200 letters)." };
  if (!UUID.test(id || subject)) return { error: "Unknown topic." };
  const db = createAdminClient();
  if (id) {
    // Shown or Hidden changes only when this form's choice differs from what it showed when it was opened: a page that is
    // out of date (the topic was hidden meanwhile) saves the name and leaves the status as it is now.
    const pick = fd.get("status") === "hidden" ? "hidden" : "active", changed = pick !== (fd.get("was") === "hidden" ? "hidden" : "active");
    const { data, error } = await db.from("topics").update(changed ? { title, status: pick } : { title }).eq("id", id).select("status").maybeSingle();
    if (error) return { error: "Could not save." };
    if (!data) return { error: "Unknown topic." };
    await audit(me.id, "structure.updated", "topics", id, { title, status: data.status, status_changed: changed });
    revalidatePath("/admin/content");
    return { ok: `Saved. ${data.status === "hidden" ? "Hidden from" : "Shown to"} students.` };
  } else {
    const { data: last } = await db.from("topics").select("position").eq("subject_id", subject).order("position", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("topics").insert({ title, subject_id: subject, position: (last?.position ?? 0) + 1 }).select("id").single(); // new ones go to the end; the arrows move them
    if (error || !data) return { error: "Could not add." };
    await audit(me.id, "structure.added", "topics", data.id, { title });
  }
  revalidatePath("/admin/content");
  return { ok: id ? "Saved." : `Added “${title}”.` };
}

/** One step up or down among the topics of its subject. Students see the new order at once. */
export async function moveTopic(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id")), step = fd.get("dir") === "up" ? -1 : 1;
  if (!UUID.test(id)) return { error: "Unknown topic." };
  const db = createAdminClient();
  const { data: node } = await db.from("topics").select("subject_id").eq("id", id).maybeSingle();
  if (!node) return { error: "Unknown topic." };
  const { data } = await db.from("topics").select("id, title, position").eq("subject_id", node.subject_id);
  const list = (data ?? []).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)), i = list.findIndex((x) => x.id === id), j = i + step;
  if (j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  const done = await Promise.all(list.flatMap((x, k) => (x.position === k + 1 ? [] : [db.from("topics").update({ position: k + 1 }).eq("id", x.id)])));
  revalidatePath("/admin/content");
  if (done.some((r) => r.error)) return { error: "Could not change the order." };
  await audit(me.id, "structure.moved", "topics", id, { to: j + 1 });
  return {};
}

export async function saveObjectives(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id"));
  const lines = String(fd.get("objectives") ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const { error } = await createAdminClient().from("topics").update({ learning_objectives: lines }).eq("id", id);
  if (error) return { error: "Could not save." };
  await audit(me.id, "topic.objectives_saved", "topics", id, { count: lines.length });
  revalidatePath("/admin/content");
  return { ok: "Saved." };
}

/** Delete works only when nothing is inside; the message names what is there and says to hide instead. */
export async function deleteTopic(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]), id = String(fd.get("id"));
  if (!UUID.test(id)) return { error: "Unknown topic." };
  const db = createAdminClient();
  const has = (t: string) => db.from(t).select("id", { count: "exact", head: true }).eq("topic_id", id);
  const found = await Promise.all([has("notes").is("purged_at", null), has("mcqs"), has("flashcards"), has("own_notes"), has("attempts")]);
  if (found.some((r) => r.error)) return { error: "Could not check what is inside this topic. Please try again." };
  const inside = ["notes", "questions", "flashcards", "students’ own notes", "students’ answers"].filter((_, i) => (found[i].count ?? 0) > 0);
  if (inside.length) return { error: `This topic still has ${inside.join(", ")}. Hide it instead, or move its content to another topic first.` };
  // What is left of notes already deleted for good, and of the old textbook page ranges, goes with the topic.
  await db.from("notes").delete().eq("topic_id", id).not("purged_at", "is", null);
  await db.from("chapter_topics").delete().eq("topic_id", id);
  const { data: gone, error } = await db.from("topics").delete().eq("id", id).select("title").maybeSingle();
  if (error) return { error: "This topic still has things inside it. Hide it instead of deleting." };
  if (!gone) return { error: "Unknown topic." };
  await audit(me.id, "structure.deleted", "topics", id, { title: gone.title });
  revalidatePath("/admin/content");
  return { ok: "Deleted." };
}

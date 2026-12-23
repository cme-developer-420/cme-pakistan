"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

const TABLES = { year: "years", block: "blocks", module: "modules", subject: "subjects", topic: "topics" } as const;
const PARENT = { block: "year_id", module: "block_id", subject: "module_id", topic: "subject_id" } as const;
const DEFAULT_SUBJECTS = ["Physiology", "Anatomy", "Biochemistry", "Histology", "Embryology", "Minors"];

const UUID = /^[0-9a-f-]{36}$/;

export type Msg = { ok?: string; error?: string };

/** Add or edit one node of Year > Block > Module > Subject > Topic. */
export async function saveNode(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const level = String(fd.get("level")) as keyof typeof TABLES;
  if (!(level in TABLES)) return { error: "Unknown item." };
  const id = String(fd.get("id") ?? "");
  const title = String(fd.get("title") ?? "").trim();
  if (!title || title.length > 200) return { error: "Please type a name (up to 200 letters)." };
  const status = fd.get("status") === "hidden" ? "hidden" : "active";
  const db = createAdminClient();
  if (id) {
    const { error } = await db.from(TABLES[level]).update({ title, status }).eq("id", id);
    if (error) return { error: error.code === "23505" ? "That name already exists here." : "Could not save." };
    await audit(me.id, "structure.updated", TABLES[level], id, { title, status });
  } else {
    const parent = String(fd.get("parent_id"));
    if (level === "year" || !UUID.test(parent)) return { error: "Unknown item." };
    const up = PARENT[level], { data: last } = await db.from(TABLES[level]).select("position").eq(up, parent).order("position", { ascending: false }).limit(1).maybeSingle();
    const row = { title, status, [up]: parent, position: (last?.position ?? 0) + 1 }; // new ones go to the end; the arrows move them
    const { data, error } = await db.from(TABLES[level]).insert(row).select("id").single();
    if (error || !data) return { error: error?.code === "23505" ? "That name already exists here." : "Could not add." };
    if (level === "module") { // every module gets the same six subjects, incl. Minors
      await db.from("subjects").insert(DEFAULT_SUBJECTS.map((t, i) => ({ module_id: data.id, title: t, position: i + 1 })));
    }
    await audit(me.id, "structure.added", TABLES[level], data.id, { title });
  }
  revalidatePath("/admin/content");
  return { ok: id ? "Saved." : `Added “${title}”.` };
}

/** One step up or down among its neighbours. Students see the new order at once. */
export async function moveNode(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const level = String(fd.get("level")) as keyof typeof TABLES, id = String(fd.get("id")), step = fd.get("dir") === "up" ? -1 : 1;
  if (!(level in PARENT) || !UUID.test(id)) return { error: "Unknown item." };
  const db = createAdminClient(), up = PARENT[level as keyof typeof PARENT];
  const { data: node } = await db.from(TABLES[level]).select("*").eq("id", id).maybeSingle();
  if (!node) return { error: "Unknown item." };
  const { data } = await db.from(TABLES[level]).select("id, title, position").eq(up, node[up]);
  const list = (data ?? []).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)), i = list.findIndex((x) => x.id === id), j = i + step;
  if (j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  const done = await Promise.all(list.flatMap((x, k) => (x.position === k + 1 ? [] : [db.from(TABLES[level]).update({ position: k + 1 }).eq("id", x.id)])));
  revalidatePath("/admin/content");
  if (done.some((r) => r.error)) return { error: "Could not change the order." };
  await audit(me.id, "structure.moved", TABLES[level], id, { to: j + 1 });
  return {};
}

export async function saveObjectives(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id"));
  const lines = String(fd.get("objectives") ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 60);
  if (lines.some((l) => l.length > 500)) return { error: "Each learning objective must be under 500 letters." };
  const { error } = await createAdminClient().from("topics").update({ learning_objectives: lines }).eq("id", id);
  if (error) return { error: "Could not save." };
  await audit(me.id, "topic.objectives_saved", "topics", id, { count: lines.length });
  revalidatePath("/admin/content");
  return { ok: "Saved." };
}

/** Delete works only when nothing is inside; the message names what is there and says to hide instead. */
export async function deleteNode(_: Msg, fd: FormData): Promise<Msg> {
  const level = String(fd.get("level")) as keyof typeof TABLES, id = String(fd.get("id"));
  const me = await requireAdmin(level === "topic" ? ["author", "superadmin"] : ["superadmin"]);
  if (!(level in TABLES) || !UUID.test(id)) return { error: "Unknown item." };
  const db = createAdminClient();
  if (level === "topic") {
    const has = (t: string) => db.from(t).select("id", { count: "exact", head: true }).eq("topic_id", id);
    const found = await Promise.all([has("notes").is("purged_at", null), has("mcqs"), has("flashcards"), has("own_notes"), has("attempts")]);
    if (found.some((r) => r.error)) return { error: "Could not check what is inside this topic. Please try again." };
    const inside = ["notes", "questions", "flashcards", "students’ own notes", "students’ answers"].filter((_, i) => (found[i].count ?? 0) > 0);
    if (inside.length) return { error: `This topic still has ${inside.join(", ")}. Hide it instead, or move its content to another topic first.` };
    // What is left of notes already deleted for good, and of the old textbook page ranges, goes with the topic.
    await db.from("notes").delete().eq("topic_id", id).not("purged_at", "is", null);
    await db.from("chapter_topics").delete().eq("topic_id", id);
  }
  const { data: gone, error } = await db.from(TABLES[level]).delete().eq("id", id).select("title").maybeSingle();
  if (error) return { error: "This item still has things inside it. Hide it instead of deleting." };
  await audit(me.id, "structure.deleted", TABLES[level], id, { title: gone?.title });
  revalidatePath("/admin/content");
  return { ok: "Deleted." };
}

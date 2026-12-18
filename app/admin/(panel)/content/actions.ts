"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

const TABLES = { year: "years", block: "blocks", module: "modules", subject: "subjects", topic: "topics" } as const;
const PARENT = { block: "year_id", module: "block_id", subject: "module_id", topic: "subject_id" } as const;
const DEFAULT_SUBJECTS = ["Physiology", "Anatomy", "Biochemistry", "Histology", "Embryology", "Minors"];

export type Msg = { ok?: string; error?: string };

/** Add or edit one node of Year > Block > Module > Subject > Topic. */
export async function saveNode(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const level = String(fd.get("level")) as keyof typeof TABLES;
  if (!(level in TABLES)) return { error: "Unknown item." };
  const id = String(fd.get("id") ?? "");
  const title = String(fd.get("title") ?? "").trim();
  if (!title || title.length > 200) return { error: "Please type a name (up to 200 letters)." };
  const position = Math.max(0, Math.min(9999, parseInt(String(fd.get("position") ?? "0"), 10) || 0));
  const status = fd.get("status") === "hidden" ? "hidden" : "active";
  const db = createAdminClient();
  if (id) {
    const { error } = await db.from(TABLES[level]).update({ title, position, status }).eq("id", id);
    if (error) return { error: error.code === "23505" ? "That name already exists here." : "Could not save." };
    await audit(me.id, "structure.updated", TABLES[level], id, { title, status });
  } else {
    const row: Record<string, unknown> = { title, position, status };
    if (level !== "year") row[PARENT[level as keyof typeof PARENT]] = String(fd.get("parent_id"));
    const { data, error } = await db.from(TABLES[level]).insert(row).select("id").single();
    if (error || !data) return { error: error?.code === "23505" ? "That name already exists here." : "Could not add." };
    if (level === "module") { // every module gets the same six subjects, incl. Minors
      await db.from("subjects").insert(DEFAULT_SUBJECTS.map((t, i) => ({ module_id: data.id, title: t, position: i + 1 })));
    }
    await audit(me.id, "structure.added", TABLES[level], data.id, { title });
  }
  revalidatePath("/admin/content");
  return { ok: "Saved." };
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

/** Delete is blocked when anything is attached; the plain message says to hide instead. */
export async function deleteNode(_: Msg, fd: FormData): Promise<Msg> {
  const me = await requireAdmin(["superadmin"]);
  const level = String(fd.get("level")) as keyof typeof TABLES;
  const id = String(fd.get("id"));
  if (!(level in TABLES)) return { error: "Unknown item." };
  const db = createAdminClient();
  if (level === "topic") {
    const [a, b, c, d] = await Promise.all([
      db.from("mcqs").select("id", { count: "exact", head: true }).eq("topic_id", id),
      db.from("notes").select("id", { count: "exact", head: true }).eq("topic_id", id),
      db.from("chapter_topics").select("chapter_id", { count: "exact", head: true }).eq("topic_id", id),
      db.from("attempts").select("id", { count: "exact", head: true }).eq("topic_id", id),
    ]);
    if ((a.count ?? 0) + (b.count ?? 0) + (c.count ?? 0) + (d.count ?? 0) > 0)
      return { error: "This topic has content or student history. Hide it instead of deleting." };
  }
  const { error } = await db.from(TABLES[level]).delete().eq("id", id);
  if (error) return { error: "This item still has things inside it. Hide it instead of deleting." };
  await audit(me.id, "structure.deleted", TABLES[level], id);
  revalidatePath("/admin/content");
  return { ok: "Deleted." };
}

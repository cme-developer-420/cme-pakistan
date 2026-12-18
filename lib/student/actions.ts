"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { bumpActivity, recomputeTopic } from "@/lib/student/progress-write";

/** Bookmark / unbookmark an MCQ or note. Free students have a small limit (config setting). */
export async function toggleBookmark(fd: FormData) {
  const v = await requireViewer();
  const type = String(fd.get("type")), id = String(fd.get("id"));
  if (!["mcq", "note", "chapter"].includes(type) || !/^[0-9a-f-]{36}$/.test(id)) return;
  const back = String(fd.get("back") ?? "/bookmarks");
  const db = createAdminClient();
  const { data: has } = await db.from("bookmarks").select("id").eq("student_id", v.id).eq("target_type", type).eq("target_id", id).maybeSingle();
  if (has) await db.from("bookmarks").delete().eq("id", has.id);
  else {
    // the student must be able to see the item (RLS) — locked content cannot be bookmarked by guessing ids
    const sb = await createClient();
    const table = type === "mcq" ? "mcqs" : type === "note" ? "notes" : "textbook_chapters";
    const { data: visible } = await sb.from(table).select("id").eq("id", id).maybeSingle();
    if (!visible) return;
    if (v.plan === "free") {
      const { data: lim } = await db.from("site_settings").select("value").eq("key", "free_bookmark_limit").single();
      const { count } = await db.from("bookmarks").select("id", { count: "exact", head: true }).eq("student_id", v.id);
      if ((count ?? 0) >= (parseInt(lim?.value ?? "20", 10) || 20)) return;
    }
    await db.from("bookmarks").insert({ student_id: v.id, target_type: type, target_id: id });
  }
  revalidatePath(back);
}

/** "Mark notes as done" for a topic. Only possible when the student can actually open some notes. */
export async function setNotesDone(fd: FormData) {
  const v = await requireViewer();
  const topicId = String(fd.get("topic")), done = fd.get("done") === "1";
  if (!/^[0-9a-f-]{36}$/.test(topicId)) return;
  const sb = await createClient();
  const { data: res } = await sb.rpc("topic_resources", { p_topic: topicId });
  if (!(res as { locked: boolean }[] | null)?.some((r) => !r.locked)) return;
  const db = createAdminClient();
  await db.from("topic_progress").upsert({ student_id: v.id, topic_id: topicId, notes_done: done, updated_at: new Date().toISOString() }, { onConflict: "student_id,topic_id" });
  if (done) await bumpActivity(v.id, "notes_done");
  await recomputeTopic(v.id, topicId);
  revalidatePath(`/topic/${topicId}`);
  revalidatePath("/");
}

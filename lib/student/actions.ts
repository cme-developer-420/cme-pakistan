"use server";

import { revalidatePath } from "next/cache";
import { readSignup, validateProfile } from "@/lib/auth/validate";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { bumpActivity, recomputeTopic } from "@/lib/student/progress-write";

export type BookmarkResult = { on?: boolean; error?: string };

/** Bookmark / unbookmark an MCQ or note. Free students have a small limit (config setting). */
export async function toggleBookmark(_: BookmarkResult, fd: FormData): Promise<BookmarkResult> {
  const v = await requireViewer();
  const type = String(fd.get("type")), id = String(fd.get("id"));
  if (!["mcq", "note", "chapter"].includes(type) || !/^[0-9a-f-]{36}$/.test(id)) return {};
  const back = String(fd.get("back") ?? "/bookmarks");
  const db = createAdminClient();
  const { data: has } = await db.from("bookmarks").select("id").eq("student_id", v.id).eq("target_type", type).eq("target_id", id).maybeSingle();
  if (has) await db.from("bookmarks").delete().eq("id", has.id);
  else {
    // the student must be able to see the item (RLS) — locked content cannot be bookmarked by guessing ids
    const sb = await createClient();
    const table = type === "mcq" ? "mcqs" : type === "note" ? "notes" : "textbook_chapters";
    const { data: visible } = await sb.from(table).select("id").eq("id", id).maybeSingle();
    if (!visible) return { error: "This item is not open on your plan." };
    if (v.plan === "free") {
      const { data: lim } = await db.from("site_settings").select("value").eq("key", "free_bookmark_limit").single();
      const { count } = await db.from("bookmarks").select("id", { count: "exact", head: true }).eq("student_id", v.id);
      if ((count ?? 0) >= (parseInt(lim?.value ?? "20", 10) || 20)) return { error: "Your bookmarks are full on the Free plan. Remove one first." };
    }
    await db.from("bookmarks").insert({ student_id: v.id, target_type: type, target_id: id });
  }
  revalidatePath(back);
  return { on: !has };
}

/** Bookmarks page: remove (plain form). */
export async function removeBookmark(fd: FormData) {
  const v = await requireViewer();
  const type = String(fd.get("type")), id = String(fd.get("id"));
  if (!["mcq", "note", "chapter"].includes(type) || !/^[0-9a-f-]{36}$/.test(id)) return;
  await createAdminClient().from("bookmarks").delete().eq("student_id", v.id).eq("target_type", type).eq("target_id", id);
  revalidatePath("/bookmarks");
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

type ProfileValues = { name: string; whatsapp: string; college: string; university: string; year: string };
export type ProfileState = { values: ProfileValues; saved?: boolean; error?: string };

/** Settings: the student edits their own profile. Written as the student, so RLS and the column grants decide. */
export async function saveProfile(_: ProfileState, fd: FormData): Promise<ProfileState> {
  const v = await requireViewer();
  const { name, whatsapp, college, university, year } = readSignup(fd);
  const values = { name, whatsapp, college, university, year };
  const error = validateProfile(values);
  if (error) return { values, error };
  const { data, error: failed } = await (await createClient()).from("profiles").update({ display_name: name, whatsapp, college, university, year }).eq("id", v.id).select("id");
  if (failed || !data?.length) return { values, error: "Your changes could not be saved. Please try again." };
  revalidatePath("/", "layout");
  return { values, saved: true };
}

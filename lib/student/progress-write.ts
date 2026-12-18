import { createAdminClient } from "@/lib/supabase/admin";
import { pktDate } from "@/lib/time";

/** Recompute completed_at for one topic after notes/MCQ activity (server-only, incremental). */
export async function recomputeTopic(studentId: string, topicId: string) {
  const db = createAdminClient();
  const [{ data: row }, mcq, lec, tb] = await Promise.all([
    db.from("topic_progress").select("notes_done, mcqs_attempted, completed_at").eq("student_id", studentId).eq("topic_id", topicId).maybeSingle(),
    db.from("mcqs").select("id", { count: "exact", head: true }).eq("topic_id", topicId).eq("status", "published"),
    db.from("notes").select("id", { count: "exact", head: true }).eq("topic_id", topicId).eq("kind", "lecture").eq("status", "published"),
    db.from("chapter_topics").select("chapter_id, textbook_chapters!inner(status)", { count: "exact", head: true }).eq("topic_id", topicId).eq("textbook_chapters.status", "published"),
  ]);
  if (!row) return;
  const hasMcqs = (mcq.count ?? 0) > 0, hasNotes = (lec.count ?? 0) + (tb.count ?? 0) > 0;
  const mcqsDone = hasMcqs && row.mcqs_attempted >= (mcq.count ?? 0);
  const complete = (hasMcqs || hasNotes) && (!hasNotes || row.notes_done) && (!hasMcqs || mcqsDone);
  await db.from("topic_progress").update({
    mcqs_done: mcqsDone, completed_at: complete ? row.completed_at ?? new Date().toISOString() : null, updated_at: new Date().toISOString(),
  }).eq("student_id", studentId).eq("topic_id", topicId);
}

/** Bump today's (PKT) activity counters. */
export async function bumpActivity(studentId: string, field: "mcqs_answered" | "notes_opened" | "notes_done", by = 1) {
  const db = createAdminClient();
  const day = pktDate();
  const { data } = await db.from("daily_activity").select(field).eq("student_id", studentId).eq("day", day).maybeSingle();
  const cur = ((data as Record<string, number> | null)?.[field]) ?? 0;
  await db.from("daily_activity").upsert({ student_id: studentId, day, [field]: cur + by }, { onConflict: "student_id,day" });
}

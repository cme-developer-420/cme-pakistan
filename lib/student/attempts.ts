import { createAdminClient } from "@/lib/supabase/admin";
import { bumpActivity, recomputeTopic } from "@/lib/student/progress-write";

export type AttemptInput = {
  studentId: string; mcqId: string; topicId: string; chosenOptionId: string | null; isCorrect: boolean;
  seconds: number; confidence: number | null; assisted: boolean; mode: "tutor" | "practice" | "mock"; area: "qbank" | "quiz_builder" | "mock"; sessionId: string;
};

/** Lean attempt rows (IDs + small numbers only) plus incremental progress counters. */
export async function recordAttempts(rows: AttemptInput[]) {
  if (!rows.length) return;
  const db = createAdminClient();
  const student = rows[0].studentId;
  const mcqIds = [...new Set(rows.map((r) => r.mcqId))];
  const { data: prior } = await db.from("attempts").select("mcq_id").eq("student_id", student).in("mcq_id", mcqIds);
  const seen = new Set((prior ?? []).map((p) => p.mcq_id));
  await db.from("attempts").insert(rows.map((r) => ({
    student_id: r.studentId, mcq_id: r.mcqId, topic_id: r.topicId, chosen_option_id: r.chosenOptionId, is_correct: r.isCorrect,
    seconds: r.seconds, confidence: r.confidence, assisted: r.assisted, mode: r.mode, area: r.area, session_id: r.sessionId,
  })));
  // distinct MCQs newly attempted per topic
  const fresh = new Map<string, number>();
  for (const r of rows) if (!seen.has(r.mcqId)) { seen.add(r.mcqId); fresh.set(r.topicId, (fresh.get(r.topicId) ?? 0) + 1); }
  for (const [topicId, n] of fresh) {
    const { data: cur } = await db.from("topic_progress").select("mcqs_attempted").eq("student_id", student).eq("topic_id", topicId).maybeSingle();
    await db.from("topic_progress").upsert({ student_id: student, topic_id: topicId, mcqs_attempted: (cur?.mcqs_attempted ?? 0) + n, updated_at: new Date().toISOString() }, { onConflict: "student_id,topic_id" });
  }
  for (const topicId of new Set(rows.map((r) => r.topicId))) await recomputeTopic(student, topicId);
  await bumpActivity(student, "mcqs_answered", rows.length);
}

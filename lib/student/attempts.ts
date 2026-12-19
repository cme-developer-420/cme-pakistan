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
  // per topic: distinct MCQs newly attempted + all attempts / correct (atomic increments, no scans later)
  const per = new Map<string, { fresh: number; total: number; correct: number }>();
  for (const r of rows) {
    const p = per.get(r.topicId) ?? { fresh: 0, total: 0, correct: 0 };
    p.total++; if (r.isCorrect) p.correct++;
    if (!seen.has(r.mcqId)) { seen.add(r.mcqId); p.fresh++; }
    per.set(r.topicId, p);
  }
  for (const [topicId, p] of per) {
    const { error } = await db.rpc("bump_topic_attempts", { p_student: student, p_topic: topicId, p_fresh: p.fresh, p_total: p.total, p_correct: p.correct });
    if (error) throw new Error("Could not update progress counters.");
  }
  for (const topicId of new Set(rows.map((r) => r.topicId))) await recomputeTopic(student, topicId);
  await bumpActivity(student, "mcqs_answered", rows.length);
}

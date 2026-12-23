import { createAdminClient } from "@/lib/supabase/admin";
import { recomputeTopic } from "@/lib/student/progress-write";

export type AttemptInput = {
  studentId: string; mcqId: string; topicId: string; chosenOptionId: string | null; isCorrect: boolean;
  seconds: number; confidence: number | null; assisted: boolean; mode: "tutor" | "practice" | "mock"; area: "qbank" | "quiz_builder" | "mock"; sessionId: string;
};

/** Lean attempt rows (IDs + small numbers only). The database counts them in the same step: per day in answer_days, per topic in topic_progress. */
export async function recordAttempts(rows: AttemptInput[]) {
  if (!rows.length) return;
  const { error } = await createAdminClient().from("attempts").insert(rows.map((r) => ({
    student_id: r.studentId, mcq_id: r.mcqId, topic_id: r.topicId, chosen_option_id: r.chosenOptionId, is_correct: r.isCorrect,
    seconds: r.seconds, confidence: r.confidence, assisted: r.assisted, mode: r.mode, area: r.area, session_id: r.sessionId,
  })));
  if (error) throw new Error(`Could not save the answers: ${error.message}`);
  for (const topicId of new Set(rows.map((r) => r.topicId))) await recomputeTopic(rows[0].studentId, topicId);
}

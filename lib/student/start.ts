import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowRate } from "@/lib/auth/session";

export const MAX_SESSION = 100;

/** Published MCQ ids the student may read (RLS-limited) for a set of topics, stable order. */
export async function mcqIdsForTopics(topicIds: string[]): Promise<string[]> {
  if (!topicIds.length) return [];
  const sb = await createClient();
  const out: string[] = [];
  for (let i = 0; i < topicIds.length; i += 100) {
    const { data } = await sb.from("mcqs").select("id,public_id").in("topic_id", topicIds.slice(i, i + 100)).order("public_id").limit(5000);
    out.push(...(data ?? []).map((d) => d.id));
  }
  return out;
}

export async function topicsInScope(scope: { topic?: string; subject?: string; module?: string; block?: string }): Promise<string[]> {
  const sb = await createClient();
  if (scope.topic) return [scope.topic];
  let subjectIds: string[] = [];
  if (scope.subject) subjectIds = [scope.subject];
  else {
    let moduleIds: string[] = [];
    if (scope.module) moduleIds = [scope.module];
    else if (scope.block) moduleIds = ((await sb.from("modules").select("id").eq("block_id", scope.block)).data ?? []).map((m) => m.id);
    subjectIds = ((await sb.from("subjects").select("id").in("module_id", moduleIds)).data ?? []).map((s) => s.id);
  }
  return ((await sb.from("topics").select("id").in("subject_id", subjectIds)).data ?? []).map((t) => t.id);
}

/** The student's pools for Quiz Builder / retry: previously wrong, bookmarked, already seen. */
export async function studentPools(studentId: string) {
  const db = createAdminClient();
  const [att, bm] = await Promise.all([
    db.from("attempts").select("mcq_id,is_correct,created_at").eq("student_id", studentId).order("created_at", { ascending: false }).limit(20000),
    db.from("bookmarks").select("target_id").eq("student_id", studentId).eq("target_type", "mcq"),
  ]);
  const latest = new Map<string, boolean>();
  for (const a of att.data ?? []) if (!latest.has(a.mcq_id)) latest.set(a.mcq_id, a.is_correct); // newest first
  return {
    seen: new Set(latest.keys()),
    wrong: new Set([...latest].filter(([, ok]) => !ok).map(([id]) => id)),
    bookmarked: new Set((bm.data ?? []).map((b) => b.target_id)),
  };
}

export async function createSession(studentId: string, o: { ids: string[]; mode: "tutor" | "practice"; area: "qbank" | "quiz_builder"; config: Record<string, unknown> }): Promise<string | null> {
  const ids = o.ids.slice(0, MAX_SESSION);
  if (!ids.length || !(await allowRate("session", studentId))) return null;
  const { data } = await createAdminClient().from("quiz_sessions").insert({ student_id: studentId, area: o.area, mode: o.mode, config: o.config, question_ids: ids }).select("id").single();
  return data?.id ?? null;
}

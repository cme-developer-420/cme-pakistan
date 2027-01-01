import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowRate } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";

export const MAX_SESSION = 100;

/** Published MCQ ids the student may read (RLS-limited) for a set of topics, stable order. */
export async function mcqIdsForTopics(topicIds: string[], only: { levels?: string[]; images?: boolean } = {}): Promise<string[]> {
  if (!topicIds.length) return [];
  const sb = await createClient();
  const out: string[] = [];
  for (let i = 0; i < topicIds.length; i += 100) {
    let ask = sb.from("mcqs").select("id,public_id").in("topic_id", topicIds.slice(i, i + 100));
    if (only.levels?.length) ask = ask.in("difficulty", only.levels);
    if (only.images === false) ask = ask.eq("has_image", false);
    const { data } = await ask.order("public_id").limit(5000);
    out.push(...(data ?? []).map((d) => d.id));
  }
  return out;
}

/** Topics the student can see inside a topic/subject/module/block (rows of the automated checks are never in scope). */
export async function topicsInScope(scope: { topic?: string; subject?: string; module?: string; block?: string }): Promise<string[]> {
  const cat = await getCatalog();
  if (scope.topic) return cat.topics.filter((t) => t.id === scope.topic).map((t) => t.id);
  const moduleIds = scope.module ? [scope.module] : cat.modules.filter((m) => m.block_id === scope.block).map((m) => m.id);
  const subjectIds = scope.subject ? [scope.subject] : cat.subjects.filter((s) => moduleIds.includes(s.module_id)).map((s) => s.id);
  return cat.topics.filter((t) => subjectIds.includes(t.subject_id)).map((t) => t.id);
}

/** The questions a "start" link asks for (/qbank/start?topic=…&mode=…): one question, or the topics in a scope, or the wrong ones of it. */
export async function idsForStart(p: URLSearchParams, studentId: string): Promise<string[]> {
  const id = (k: string) => { const x = p.get(k); return x && /^[0-9a-f-]{36}$/.test(x) ? x : undefined; };
  if (id("mcq")) {
    const { data } = await (await createClient()).from("mcqs").select("id, topic_id").eq("id", id("mcq")!).maybeSingle();
    return data && (await topicsInScope({ topic: data.topic_id })).length ? [data.id] : [];
  }
  const ids = await mcqIdsForTopics(await topicsInScope({ topic: id("topic"), subject: id("subject"), module: id("module"), block: id("block") }));
  if (p.get("pool") !== "wrong") return ids;
  const pools = await studentPools(studentId);
  return ids.filter((x) => pools.wrong.has(x));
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

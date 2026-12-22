import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { nowMs } from "@/lib/time";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";
import { getCatalog } from "@/lib/student/catalog";
import { Runner } from "../../Runner";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  const sb = await createClient();
  const { data: s } = await sb.from("quiz_sessions").select("*").eq("id", id).maybeSingle(); // RLS: own sessions only
  if (!s) notFound();
  if (s.finished_at) redirect(`/session/${id}/result`);
  const items = await loadQuestions(s.question_ids);
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  // Tutor: keys only for questions ALREADY answered (restores the screen after a refresh). Practice: never.
  const revealed: Record<string, { key: Awaited<ReturnType<typeof loadKeys>>[string]; chosen: string }> = {};
  if (s.mode === "tutor") {
    const answered = items.filter((i) => answers[i.id]?.o).map((i) => i.id);
    const keys = await loadKeys(answered);
    for (const a of answered) revealed[a] = { key: keys[a], chosen: answers[a].o! };
  }
  const { data: bm } = await sb.from("bookmarks").select("target_id").eq("student_id", v.id).eq("target_type", "mcq").in("target_id", s.question_ids);
  const used = new Set(items.map((i) => i.topicId)), topics = Object.fromEntries((await getCatalog()).topics.filter((t) => used.has(t.id)).map((t) => [t.id, t.title]));
  const safeAnswers: Record<string, AnswerState> = {};
  for (const [k, a] of Object.entries(answers)) safeAnswers[k] = a;
  return (
    <Runner sessionId={id} mode={s.mode} items={items} initial={safeAnswers} revealed={revealed}
      bookmarked={(bm ?? []).map((b) => b.target_id)} flagged={Object.entries(answers).filter(([, a]) => a.f).map(([k]) => k)}
      startedAgoMs={nowMs() - new Date(s.started_at).getTime()} remainingMs={null} exitHref="/qbank" aiLocked={v.plan === "free"} topics={topics} />
  );
}

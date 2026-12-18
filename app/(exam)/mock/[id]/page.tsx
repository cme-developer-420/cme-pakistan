import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadQuestions, type AnswerState } from "@/lib/student/quiz";
import { nowMs } from "@/lib/time";
import { gradeMock } from "@/lib/student/mock-actions";
import { Runner } from "../../Runner";

export default async function MockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  if (v.plan === "free") redirect("/plans");
  const { data: s } = await createAdminClient().from("mock_sessions").select("*").eq("id", id).eq("student_id", v.id).maybeSingle();
  if (!s) notFound();
  if (s.submitted_at) redirect(`/mock/${id}/result`);
  const remaining = new Date(s.deadline_at).getTime() - nowMs();           // SERVER clock
  if (remaining <= 0) { await gradeMock(id, v.id); redirect(`/mock/${id}/result`); } // time is up: graded as-is
  const items = await loadQuestions(s.question_ids);
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  return <Runner sessionId={id} mode="mock" items={items} initial={answers} revealed={{}} bookmarked={[]} flagged={s.flagged ?? []}
    startedAgoMs={0} remainingMs={remaining} exitHref="/mocks" />;
}

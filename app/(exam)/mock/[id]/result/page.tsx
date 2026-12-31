import Link from "@/components/Link";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Results } from "../../../Results";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";

export default async function MockResult({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  const { data: s } = await createAdminClient().from("mock_sessions").select("*, mock_exams(title)").eq("id", id).eq("student_id", v.id).maybeSingle();
  if (!s) notFound();
  if (!s.submitted_at) redirect(`/mock/${id}`);
  const items = await loadQuestions(s.question_ids), keys = await loadKeys(items.map((i) => i.id)); // keys only for what may still be shown
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  const taken = Math.min(new Date(s.submitted_at).getTime(), new Date(s.deadline_at).getTime()) - new Date(s.started_at).getTime();
  const mins = Math.floor(taken / 60000), secs = Math.floor((taken % 60000) / 1000);
  const title = (s.mock_exams as { title: string } | null)?.title ?? "Mock exam";
  return <Results title={title} trail={[["Mock Exams", "/mocks"]]} items={items} answers={answers} keys={keys} extra={["Time taken", `${mins}:${String(secs).padStart(2, "0")}`]} actions={<Link className="btn-ghost" href="/mocks">Back to Mock Exams</Link>} />;
}

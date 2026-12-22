import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Review } from "../../../Review";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";

export default async function MockResult({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  const { data: s } = await createAdminClient().from("mock_sessions").select("*").eq("id", id).eq("student_id", v.id).maybeSingle();
  if (!s) notFound();
  if (!s.submitted_at) redirect(`/mock/${id}`);
  const [items, keys] = await Promise.all([loadQuestions(s.question_ids), loadKeys(s.question_ids)]);
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  const taken = Math.min(new Date(s.submitted_at).getTime(), new Date(s.deadline_at).getTime()) - new Date(s.started_at).getTime();
  const wrong = items.filter((q) => answers[q.id]?.o && answers[q.id].o !== keys[q.id]?.correctId).length;
  const blank = (s.total ?? 0) - (s.score ?? 0) - wrong;
  const mins = Math.floor(taken / 60000), secs = Math.floor((taken % 60000) / 1000);
  return (
    <main className="content results">
      <h1 className="page-title">Mock exam results</h1>
      <div className="figures">
        <div><span>Score</span><b>{s.score} of {s.total}</b><small>{Math.round(((s.score ?? 0) / (s.total || 1)) * 100)}%</small></div>
        <div><span>Wrong</span><b>{wrong}</b></div>
        {blank > 0 && <div><span>Not answered</span><b>{blank}</b></div>}
        <div><span>Time taken</span><b>{mins}:{String(secs).padStart(2, "0")}</b></div>
      </div>
      <div className="actions"><Link className="btn-link" href="/mocks">Back to Mock Exams</Link></div>
      <Review items={items} answers={answers} keys={keys} />
    </main>
  );
}

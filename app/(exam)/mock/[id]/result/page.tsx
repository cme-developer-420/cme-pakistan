import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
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
  const mins = Math.floor(taken / 60000), secs = Math.floor((taken % 60000) / 1000);
  return (
    <main className="content" style={{ maxWidth: 900, margin: "0 auto" }}>
      <h1 className="page-title">Mock exam results</h1>
      <div className="result-grid" style={{ margin: "16px 0" }}>
        <div className="card stat"><b>{s.score} / {s.total}</b><span>Score · {Math.round(((s.score ?? 0) / (s.total || 1)) * 100)}%</span></div>
        <div className="card stat ok"><b>{s.score}</b><span>Correct</span></div>
        <div className="card stat bad"><b>{wrong}</b><span>Wrong · {(s.total ?? 0) - (s.score ?? 0) - wrong} blank</span></div>
        <div className="card stat"><b>{mins}:{String(secs).padStart(2, "0")}</b><span>Time taken</span></div>
      </div>
      <p><Link className="btn-link" href="/mocks">Back to Mock Exams</Link></p>
      <section className="card" style={{ marginTop: 16 }}><h2 style={{ fontSize: 20 }}>Review</h2>
        {items.map((q, i) => { const a = answers[q.id], k = keys[q.id]; return (
          <div key={q.id} className="review-q"><p><b>{i + 1}.</b> <span className="mcq-id">{q.publicId}</span> {a?.o ? (a.o === k?.correctId ? <span className="status-ok">Correct</span> : <span className="status-err">Wrong</span>) : <span className="muted">Not answered</span>}</p><p>{q.stem}</p>
            <ul className="list">{q.options.map((o) => <li key={o.id}><b>{o.label}.</b> {o.text} {o.id === k?.correctId && <span className="status-ok">✔ correct</span>}{a?.o === o.id && o.id !== k?.correctId && <span className="status-err"> ← your answer</span>}<br /><span className="muted">{k?.explanations[o.id]}</span></li>)}</ul></div>); })}
      </section>
    </main>
  );
}

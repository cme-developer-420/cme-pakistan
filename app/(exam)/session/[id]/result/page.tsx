import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";

export default async function SessionResult({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: s } = await (await createClient()).from("quiz_sessions").select("*").eq("id", id).maybeSingle();
  if (!s) notFound();
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  if (!s.finished_at) {
    return <main className="content"><p>This session is still open. <Link href={`/session/${id}`}>Go back to it</Link>.</p></main>;
  }
  const [items, keys] = await Promise.all([loadQuestions(s.question_ids), loadKeys(s.question_ids)]); // session is finished: review allowed
  const rows = items.map((q) => ({ q, a: answers[q.id], k: keys[q.id] }));
  const correct = rows.filter((r) => r.a?.o && r.a.o === r.k?.correctId).length;
  const wrong = rows.filter((r) => r.a?.o && r.a.o !== r.k?.correctId).length;
  const skipped = rows.length - correct - wrong;
  return (
    <main className="content" style={{ maxWidth: 900, margin: "0 auto" }}>
      <h1 className="page-title">Results</h1>
      <div className="result-grid" style={{ margin: "16px 0" }}>
        <div className="card stat"><b>{correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0}%</b><span>Score on answered</span></div><div className="card stat ok"><b>{correct}</b><span>Correct</span></div><div className="card stat bad"><b>{wrong}</b><span>Wrong</span></div><div className="card stat"><b>{skipped}</b><span>Not answered</span></div>
      </div>
      <p className="inline-form"><Link className="btn-link" href="/qbank">Back to MCQ Bank</Link>
        {wrong > 0 && <Link className="btn-link ghost" href="/qbank/review/retry?mode=tutor">Retry the wrong ones</Link>}</p>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 20 }}>Review</h2>
        {rows.map(({ q, a, k }, i) => (
          <div key={q.id} className="review-q">
            <p><b>{i + 1}.</b> <span className="mcq-id">{q.publicId}</span> {a?.o ? (a.o === k?.correctId ? <span className="status-ok">Correct</span> : <span className="status-err">Wrong</span>) : <span className="muted">Not answered</span>}</p>
            <p>{q.stem}</p>
            <ul className="list">{q.options.map((o) => (
              <li key={o.id}><b>{o.label}.</b> {o.text} {o.id === k?.correctId && <span className="status-ok">✔ correct</span>}{a?.o === o.id && o.id !== k?.correctId && <span className="status-err"> ← your answer</span>}
                <br /><span className="muted">{k?.explanations[o.id]}</span></li>))}</ul>
          </div>))}
      </section>
    </main>
  );
}

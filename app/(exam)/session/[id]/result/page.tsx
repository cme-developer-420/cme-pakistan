import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Review } from "../../../Review";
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
    <main className="content results">
      <h1 className="page-title">Results</h1>
      <div className="figures">
        <div><span>Score</span><b>{correct} of {rows.length}</b>{correct + wrong > 0 && correct + wrong < rows.length && <small>{Math.round((correct / (correct + wrong)) * 100)}% of the ones you answered</small>}</div>
        <div><span>Wrong</span><b>{wrong}</b></div>
        {skipped > 0 && <div><span>Not answered</span><b>{skipped}</b></div>}
      </div>
      <div className="actions">{wrong > 0 && <Link className="btn-link" href="/qbank/review/retry?mode=tutor">Retry the wrong ones</Link>}<Link className={`btn-link${wrong > 0 ? " ghost" : ""}`} href="/qbank">Back to MCQ Bank</Link></div>
      <Review items={items} answers={answers} keys={keys} />
    </main>
  );
}

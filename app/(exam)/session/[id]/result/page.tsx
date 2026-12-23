import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Results } from "../../../Results";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";

export default async function SessionResult({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: s } = await (await createClient()).from("quiz_sessions").select("*").eq("id", id).maybeSingle();
  if (!s) notFound();
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  if (!s.finished_at) {
    return <p className="none boxed">This session is still open. <Link href={`/session/${id}`}>Go back to it</Link>.</p>;
  }
  const [items, keys] = await Promise.all([loadQuestions(s.question_ids), loadKeys(s.question_ids)]); // session is finished: review allowed
  const wrong = items.some((q) => answers[q.id]?.o && answers[q.id].o !== keys[q.id]?.correctId), built = s.area === "quiz_builder";
  const home = built ? ["Quiz Builder", "/quiz-builder"] as [string, string] : ["MCQ Bank", "/qbank"] as [string, string];
  return <Results title="Results" of="Physiology" trail={[home, ["Results"]]} items={items} answers={answers} keys={keys}
    actions={<>{wrong && <Link className="btn" href="/qbank/review/retry?mode=tutor">Retry the wrong ones</Link>}<Link className="btn-navy" href={home[1]}>{`Back to ${home[0]}`}</Link></>} />;
}

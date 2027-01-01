import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";
import { Results } from "../../Results";

const ID = /^[0-9a-f-]{36}$/;

/** Result of a previewed Practice run: built from the link itself, nothing was stored. */
export default async function PreviewResult({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireViewer();
  if (!v.preview) notFound();
  const q = await searchParams;
  const ids = (q.q ?? "").split(",").filter((x) => ID.test(x)).slice(0, 100);
  const answers: Record<string, AnswerState> = {};
  for (const pair of (q.a ?? "").split(",")) { const [m, o] = pair.split("."); if (ID.test(m ?? "") && ID.test(o ?? "") && ids.includes(m)) answers[m] = { o }; }
  const items = await loadQuestions(ids);
  if (!items.length) notFound();
  const keys = await loadKeys(items.map((i) => i.id));
  return <Results title="Results" trail={[["MCQ Bank", "/qbank"]]} items={items} answers={answers} keys={keys}
    actions={<Link className="btn" href="/qbank">Back to MCQ Bank</Link>} />;
}

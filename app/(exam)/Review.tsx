import Link from "next/link";
import { Icon } from "@/components/Icon";
import { getCatalog } from "@/lib/student/catalog";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";

const SURE = ["", "You were not sure", "You were fairly sure", "You were sure"];

/** Every question after the end: the choice made, the right answer, and why each option is right or wrong. */
export async function Review({ items, answers, keys }: { items: QItem[]; answers: Record<string, AnswerState>; keys: Record<string, Key> }) {
  const topics = new Map((await getCatalog()).topics.map((t) => [t.id, t.title]));
  return (
    <section className="card review">
      <h2>Review</h2>
      {items.map((q, i) => {
        const a = answers[q.id], k = keys[q.id], right = a?.o === k?.correctId;
        return (
          <article key={q.id} className="review-q">
            <p className="q-meta"><span>{`Question ${i + 1} `}{a?.o ? <span className={right ? "status-ok" : "status-err"}>{right ? "Correct" : "Wrong"}</span> : <span>Not answered</span>}{!!a?.o && !!a.c && <span>{SURE[a.c]}</span>}</span><span className="mcq-id">{q.publicId}</span></p>
            <p className="review-stem">{q.stem}</p>
            <ul>{q.options.map((o) => (
              <li key={o.id} className={o.id === k?.correctId ? "right" : o.id === a?.o ? "chosen" : undefined}>
                <b>{o.label}</b><span>{o.text}{o.id === k?.correctId && <>{" "}<small className="status-ok">Correct answer</small></>}{o.id === a?.o && !right && <>{" "}<small className="status-err">Your answer</small></>}<span className="muted">{k?.explanations[o.id]}</span></span>
              </li>))}</ul>
            {topics.has(q.topicId) && <Link className="read-more" href={`/topic/${q.topicId}`}><Icon name="book" size={16} />{`Read about this: ${topics.get(q.topicId) ?? ""}`}</Link>}
          </article>);
      })}
    </section>
  );
}

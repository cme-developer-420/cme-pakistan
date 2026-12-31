import Link from "@/components/Link";
import { Icon } from "@/components/Icon";
import { McqOptions, McqPicture } from "@/components/McqOptions";
import { Rich } from "@/components/Rich";
import { getCatalog } from "@/lib/student/catalog";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";

const SURE = ["", "You were not sure", "You were fairly sure", "You were sure"];

/** Every question after the end: the choice made, the right answer, and why each option is right or wrong, as in Tutor Mode. */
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
            {q.rich ? <Rich className="review-stem" blocks={q.rich} /> : <p className="review-stem">{q.stem}</p>}
            {q.image && <McqPicture className="q-img" pic={q.image} alt="Figure for this question" />}
            <McqOptions options={q.options} chosen={a?.o} answer={k} />
            {topics.has(q.topicId) && <Link className="read-more" href={`/topic/${q.topicId}`}><Icon name="book" size={16} />{`Read about this: ${topics.get(q.topicId) ?? ""}`}</Link>}
          </article>);
      })}
    </section>
  );
}

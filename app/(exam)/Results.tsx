import type { ReactNode } from "react";
import { Banner, Crumbs, Ring, RingKey } from "@/components/ui";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";
import { Review } from "./Review";

/** Result of a finished session or mock: score ring, counts, next step, then every question explained. */
export function Results({ title, of, trail, items, answers, keys, extra, actions }: { title: string; of: string; trail: [string, string?][]; items: QItem[]; answers: Record<string, AnswerState>; keys: Record<string, Key>; extra?: [string, string]; actions: ReactNode }) {
  const right = items.filter((q) => answers[q.id]?.o && answers[q.id].o === keys[q.id]?.correctId).length, tried = items.filter((q) => answers[q.id]?.o).length, blank = items.length - tried;
  return (
    <>
      <Crumbs items={trail} />
      <Banner title={title} of={of} icon="checkfile" text={`${right} of ${items.length} right.`} />
      <section className="card result-card" aria-label="Your score">
        <Ring size={148} total={items.length} parts={[[right, "var(--ok)"], [tried - right, "var(--danger)"]]} big={`${Math.round((right / (items.length || 1)) * 100)}%`} small="right" />
        <RingKey rows={[["Correct", right, "var(--ok)"], ["Wrong", tried - right, "var(--danger)"], ...(blank ? [["Not answered", blank, "var(--track)"] as [string, number, string]] : [])]} />
        {extra && <dl className="fact-line"><dt>{extra[0]}</dt><dd>{extra[1]}</dd></dl>}
        <div className="actions">{actions}</div>
      </section>
      <Review items={items} answers={answers} keys={keys} />
    </>);
}

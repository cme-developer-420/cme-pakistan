"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { MINORS_HINT } from "@/components/ui";

type Topic = { id: string; title: string; mcqs: number };
export type Branch = { id: string; title: string; topics?: Topic[]; inside?: Branch[] };

/** What ticking a branch ticks: its topics, or the subject itself when it has none. */
const inside = (b: Branch): string[] => (b.inside ? b.inside.flatMap(inside) : b.topics?.length ? b.topics.map((t) => t.id) : [b.id]);
const leaves = (b: Branch): Topic[] => b.topics ?? (b.inside ?? []).flatMap(leaves);

/** The tree: block, module, subject, topic. Ticking a branch takes every topic with questions inside it. */
export function TopicPicker({ tree, start }: { tree: Branch[]; start: string[] }) {
  const all = tree.flatMap(leaves), [on, setOn] = useState(new Set(start));
  const set = (ids: string[], v: boolean) => setOn((p) => { const n = new Set(p); ids.forEach((i) => (v ? n.add(i) : n.delete(i))); return n; });
  const picked = all.filter((t) => on.has(t.id)), mcqs = picked.reduce((a, t) => a + t.mcqs, 0);
  const branch = (b: Branch, depth: number, first: boolean) => {
    const ts = leaves(b), ids = inside(b), n = ids.filter((i) => on.has(i)).length;
    return (
      <details key={b.id} className={`twig d${depth}`} open={n > 0 || (first && depth < 3)}>
        <summary><Icon name="chev" size={16} />
          <input type="checkbox" aria-label={`All of ${b.title}`} disabled={!ids.length} checked={ids.length > 0 && n === ids.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < ids.length; }} onClick={(e) => e.stopPropagation()} onChange={(e) => set(ids, e.target.checked)} />
          <span className="grow" title={b.title === "Minors" ? MINORS_HINT : undefined}>{b.title}</span>{n > 0 ? <span className="tag">{ts.length ? `${ts.filter((t) => on.has(t.id)).length} selected` : "Selected"}</span> : ts.length > 0 && <small>{`${ts.length} ${ts.length === 1 ? "topic" : "topics"}`}</small>}</summary>
        {b.inside?.map((x, i) => branch(x, depth + 1, first && i === 0))}
        {b.topics?.map((t) => <label key={t.id} className="leaf"><input type="checkbox" name="topic" value={t.id} checked={on.has(t.id)} onChange={(e) => set([t.id], e.target.checked)} /><span className="grow">{t.title}</span><small>{`${t.mcqs} ${t.mcqs === 1 ? "MCQ" : "MCQs"}`}</small></label>)}
        {!ts.length && <p className="leaf none">No MCQs are published here.</p>}
      </details>);
  };
  return (
    <section className="card" aria-label="Select content">
      <div className="card-head"><Icon name="layers" size={26} /><h2>Select content</h2><span className="grow" />
        <span className="tag" role="status">{picked.length ? `${picked.length} ${picked.length === 1 ? "topic" : "topics"}, ${mcqs.toLocaleString("en-US")} MCQs` : on.size ? "No MCQs in this choice" : "Nothing selected"}</span>
        <button type="button" className="link-btn" disabled={!on.size} onClick={() => setOn(new Set())}><Icon name="trash" size={17} />Clear all</button></div>
      <div className="twigs">{tree.map((b, i) => branch(b, 1, i === 0))}</div>
    </section>);
}

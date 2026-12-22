"use client";

import { useState } from "react";
import { MINORS_HINT } from "@/components/ui";

type Topic = { id: string; title: string; mcqs: number };
type Group = { block: string; modules: { module: string; subjects: { subject: string; topics: Topic[] }[] }[] };

const sum = (ts: Topic[]) => ts.reduce((a, t) => a + t.mcqs, 0);

/** Modules with their subjects open: tick a topic, or tick a subject or module to take everything inside it. */
export function TopicPicker({ groups }: { groups: Group[] }) {
  const [on, setOn] = useState<Set<string>>(new Set());
  const set = (ids: string[], v: boolean) => setOn((p) => { const n = new Set(p); ids.forEach((i) => (v ? n.add(i) : n.delete(i))); return n; });
  const modules = groups.flatMap((g) => g.modules.map((m) => ({ ...m, block: g.block, topics: m.subjects.flatMap((s) => s.topics) })));
  const every = modules.flatMap((m) => m.topics), picked = every.filter((t) => on.has(t.id));
  const box = (ts: Topic[], label: string) => {
    const n = ts.filter((t) => on.has(t.id)).length;
    return <input type="checkbox" aria-label={`All of ${label}`} checked={n === ts.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < ts.length; }} onChange={(e) => set(ts.map((t) => t.id), e.target.checked)} />;
  };
  return (
    <div className="picker">
      {modules.map((m) => (
        <section key={m.module} className="contents" aria-label={m.module}>
          <label className="contents-row">{box(m.topics, m.module)}<span className="grow"><b style={{ fontSize: 17 }}>{m.module}</b><small>{m.block}</small></span><small>{sum(m.topics)} MCQs</small></label>
          {m.subjects.map((s) => (
            <div key={s.subject} className="picker-subject">
              <label className="picker-row">{box(s.topics, `${s.subject}, ${m.module}`)}<b className="grow" title={s.subject === "Minors" ? MINORS_HINT : undefined}>{s.subject}</b></label>
              {s.topics.map((t) => (
                <label key={t.id} className="picker-row topic"><input type="checkbox" name="topic" value={t.id} checked={on.has(t.id)} onChange={(e) => set([t.id], e.target.checked)} /><span className="grow">{t.title}</span><small>{t.mcqs}</small></label>))}
            </div>))}
        </section>))}
      <p className="muted" role="status">{picked.length ? `${picked.length} ${picked.length === 1 ? "topic" : "topics"} picked, ${sum(picked)} MCQs to draw from.` : "Pick at least one topic."}</p>
    </div>
  );
}

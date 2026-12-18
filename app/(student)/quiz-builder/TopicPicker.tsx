"use client";

import { useState } from "react";

type Group = { block: string; modules: { module: string; subjects: { subject: string; topics: { id: string; title: string; mcqs: number }[] }[] }[] };

/** Cross-module tree: tick any topics; ticking a subject/module/block ticks everything inside it. */
export function TopicPicker({ groups }: { groups: Group[] }) {
  const [on, setOn] = useState<Set<string>>(new Set());
  const set = (ids: string[], v: boolean) => setOn((p) => { const n = new Set(p); ids.forEach((i) => (v ? n.add(i) : n.delete(i))); return n; });
  const all = (ids: string[]) => ids.length > 0 && ids.every((i) => on.has(i));
  return (
    <div>
      {groups.map((g) => {
        const gi = g.modules.flatMap((m) => m.subjects.flatMap((s) => s.topics.map((t) => t.id)));
        return (
          <details key={g.block} className="card" style={{ marginBottom: 10 }}>
            <summary><label className="check" style={{ display: "inline-flex", gap: 8 }}><input type="checkbox" checked={all(gi)} onChange={(e) => set(gi, e.target.checked)} /> <b>{g.block}</b></label></summary>
            {g.modules.map((m) => {
              const mi = m.subjects.flatMap((s) => s.topics.map((t) => t.id));
              return (
                <details key={m.module} style={{ marginLeft: 16, marginTop: 8 }}>
                  <summary><label style={{ display: "inline-flex", gap: 8 }}><input type="checkbox" checked={all(mi)} onChange={(e) => set(mi, e.target.checked)} /> {m.module}</label></summary>
                  {m.subjects.map((s) => {
                    const si = s.topics.map((t) => t.id);
                    return (
                      <details key={s.subject} style={{ marginLeft: 16, marginTop: 6 }}>
                        <summary><label style={{ display: "inline-flex", gap: 8 }}><input type="checkbox" checked={all(si)} onChange={(e) => set(si, e.target.checked)} /> {s.subject} <span className="muted">({s.topics.reduce((a, t) => a + t.mcqs, 0)} MCQs)</span></label></summary>
                        <ul className="list" style={{ marginLeft: 24 }}>{s.topics.map((t) => <li key={t.id}><label style={{ display: "inline-flex", gap: 8 }}><input type="checkbox" name="topic" value={t.id} checked={on.has(t.id)} onChange={(e) => set([t.id], e.target.checked)} /> {t.title} <span className="muted">· {t.mcqs}</span></label></li>)}</ul>
                      </details>);
                  })}
                </details>);
            })}
          </details>);
      })}
      <p className="muted">{on.size} topics ticked</p>
    </div>
  );
}

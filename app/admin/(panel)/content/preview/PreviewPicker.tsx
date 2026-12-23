"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/Form";

type Item = { id: string; label: string };

export function PreviewPicker({ mcqs, notes, chosenMcqs, chosenNotes, action }: { mcqs: Item[]; notes: Item[]; chosenMcqs: string[]; chosenNotes: string[]; action: (fd: FormData) => void }) {
  const [m, setM] = useState(new Set(chosenMcqs));
  const [n, setN] = useState(new Set(chosenNotes));
  const flip = (s: Set<string>, set: (x: Set<string>) => void, id: string) => { const c = new Set(s); c.has(id) ? c.delete(id) : c.add(id); set(c); };
  return (
    <form action={action} className="stack">
      <section className="card"><h2>{`MCQs: ${m.size} of 10 chosen`}</h2>
        <ul className="list">{mcqs.map((x) => <li key={x.id}><label className="check" style={{ display: "flex", gap: 8 }}><input type="checkbox" name="mcq" value={x.id} checked={m.has(x.id)} onChange={() => flip(m, setM, x.id)} />{` ${x.label}`}</label></li>)}</ul>
        {!mcqs.length && <p className="muted">No published questions yet.</p>}
      </section>
      <section className="card"><h2>{`Notes: ${n.size} of 2 chosen`}</h2>
        <ul className="list">{notes.map((x) => <li key={x.id}><label className="check" style={{ display: "flex", gap: 8 }}><input type="checkbox" name="note" value={x.id} checked={n.has(x.id)} onChange={() => flip(n, setN, x.id)} />{` ${x.label}`}</label></li>)}</ul>
        {!notes.length && <p className="muted">No published notes yet.</p>}
      </section>
      <SubmitButton className="btn-primary" busy="Saving…" disabled={m.size !== 10 || n.size !== 2}>Save free preview (replaces it for all free students at once)</SubmitButton>
    </form>
  );
}

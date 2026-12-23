"use client";

import { useActionState } from "react";
import { saveMcq, type McqMsg } from "./actions";

type Opt = { label: string; text: string; explanation: string | null; is_correct: boolean };
export type McqInitial = { id?: string; topic?: string; stem?: string; difficulty?: string | null; source_tag?: string | null; has_image?: boolean; options?: Opt[]; published?: boolean };

export function McqForm({ topics, initial = {} }: { topics: string[]; initial?: McqInitial }) {
  const [state, action, pending] = useActionState<McqMsg, FormData>(saveMcq, {});
  const by = (l: string) => initial.options?.find((o) => o.label === l);
  return (
    <form action={action} className="form card">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <label>Topic (start typing its name)
        <input name="topic" list="topic-list" defaultValue={initial.topic} required autoComplete="off" />
        <datalist id="topic-list">{topics.map((t) => <option key={t} value={t} />)}</datalist>
      </label>
      <label>Question<textarea name="stem" defaultValue={initial.stem} required style={{ minHeight: 120 }} /></label>
      {(["A", "B", "C", "D", "E"] as const).map((l) => (
        <fieldset key={l} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
          <legend><b>{`Option ${l}`}</b>{l === "E" && " (optional)"}</legend>
          <label>Answer<input name={`text_${l}`} defaultValue={by(l)?.text} /></label>
          <label>{`Why is this option right or wrong?`}<textarea name={`exp_${l}`} defaultValue={by(l)?.explanation ?? ""} /></label>
          <label className="check"><input type="radio" name="correct" value={l} defaultChecked={by(l)?.is_correct} /> This is the correct answer</label>
        </fieldset>
      ))}
      <div className="field-row">
        <label>Difficulty (optional)<input name="difficulty" defaultValue={initial.difficulty ?? ""} /></label>
        <label>Source (optional)<input name="source_tag" defaultValue={initial.source_tag ?? ""} /></label>
      </div>
      <label>Picture (optional)<input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
      {initial.has_image && <label className="check"><input type="checkbox" name="remove_image" /> Remove the current picture</label>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <div className="inline-form">
        {!initial.published && <button className="btn-ghost" name="intent" value="draft" disabled={pending}>Save as draft</button>}
        <button className="btn-primary" style={{ padding: "0 24px" }} name="intent" value="submit" disabled={pending}>
          {initial.published ? "Send this change for checking" : "Send for checking"}
        </button>
      </div>
      {initial.published && <p className="muted">Students keep seeing the current version until someone else checks and publishes this change. The question ID stays the same.</p>}
    </form>
  );
}

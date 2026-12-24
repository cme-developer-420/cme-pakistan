"use client";

import { ActionForm, StillNeeded, SubmitButton } from "@/components/Form";
import { saveMcq } from "./actions";

type Opt = { label: string; text: string; explanation: string | null; is_correct: boolean };
export type McqInitial = { id?: string; topic?: string; stem?: string; difficulty?: string | null; source_tag?: string | null; key_point?: string | null; image?: string; explanation_image?: string; options?: Opt[]; published?: boolean };

export function McqForm({ topics, initial = {} }: { topics: string[]; initial?: McqInitial }) {
  const by = (l: string) => initial.options?.find((o) => o.label === l);
  /** The topic must be one from the list; option E is optional, but half of it is not. */
  const check = (f: HTMLFormElement) => {
    const at = (n: string) => f.elements.namedItem(n) as HTMLInputElement, topic = at("topic"), e = at("text_E").value.trim(), right = (f.elements.namedItem("correct") as RadioNodeList).value;
    topic.setCustomValidity(!topic.value || topics.includes(topic.value) ? "" : "a topic from the list");
    at("exp_E").setCustomValidity(e && !at("exp_E").value.trim() ? "Option E, why it is right or wrong" : "");
    at("text_E").setCustomValidity(!e && (right === "E" || at("exp_E").value.trim()) ? "Option E, answer" : "");
  };
  const picture = (name: string, label: string, now?: string) => (
    <div className="pic-field">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {now && <img src={now} alt="The picture used now" />}
      <label>{now ? `${label}. Choose a file to replace this one.` : label}<input type="file" name={name} accept="image/png,image/jpeg,image/webp,image/gif" /></label>
      {now && <label className="check"><input type="checkbox" name={`remove_${name}`} /> Remove this picture</label>}
    </div>);
  return (
    <ActionForm action={saveMcq} check={check} bigFiles="/admin/content/upload" className="form card">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <label>Topic (start typing its name)
        <input name="topic" list="topic-list" defaultValue={initial.topic} required autoComplete="off" />
        <datalist id="topic-list">{topics.map((t) => <option key={t} value={t} />)}</datalist>
      </label>
      <label>Question<textarea name="stem" defaultValue={initial.stem} required style={{ minHeight: 120 }} /></label>
      {picture("image", "Picture in the question (optional)", initial.image)}
      <p className="muted">Write the correct answer’s explanation in detail. For each wrong option one or two lines are enough.</p>
      {(["A", "B", "C", "D", "E"] as const).map((l) => (
        <fieldset key={l} className="opt-edit">
          <legend><b>{`Option ${l}`}</b>{l === "E" && " (optional)"}</legend>
          <label>Answer<input name={`text_${l}`} data-name={`Option ${l}, answer`} required={l !== "E"} defaultValue={by(l)?.text} /></label>
          <label>{`Why is this option right or wrong?`}<textarea name={`exp_${l}`} data-name={`Option ${l}, why it is right or wrong`} required={l !== "E"} defaultValue={by(l)?.explanation ?? ""} /></label>
          <label className="check"><input type="radio" name="correct" value={l} data-name="the correct answer" required defaultChecked={by(l)?.is_correct} /> This is the correct answer</label>
        </fieldset>
      ))}
      {picture("explanation_image", "Diagram in the explanation of the correct answer (optional)", initial.explanation_image)}
      <label>Key point (optional, one line)<input name="key_point" maxLength={500} defaultValue={initial.key_point ?? ""} /></label>
      <div className="field-row">
        <label>Difficulty (optional)<input name="difficulty" defaultValue={initial.difficulty ?? ""} /></label>
        <label>Source (optional)<input name="source_tag" defaultValue={initial.source_tag ?? ""} /></label>
      </div>
      <StillNeeded done="Ready to be sent for checking." />
      <div className="inline-form">
        {!initial.published && <SubmitButton className="btn-ghost" busy="Saving…" name="intent" value="draft" formNoValidate>Save as draft</SubmitButton>}
        <SubmitButton className="btn-primary" busy="Sending…" name="intent" value="submit" complete>
          {initial.published ? "Send this change for checking" : "Send for checking"}
        </SubmitButton>
      </div>
      {initial.published && <p className="muted">Students keep seeing the current version until someone else checks and publishes this change. The question ID stays the same.</p>}
    </ActionForm>
  );
}

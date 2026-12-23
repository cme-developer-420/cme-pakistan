"use client";

import { useState } from "react";
import { ActionForm, StillNeeded, SubmitButton } from "@/components/Form";
import { draftWithAi, saveCard } from "./actions";

type Opt = { value: string; label: string };
export type CardInitial = { id: string; kind: string; front: string; back: string; source: string; mcq: string; hasImage: boolean; live: boolean };

const Source = ({ sources, value, optional }: { sources: Opt[]; value?: string; optional?: boolean }) => (
  <label>Notes{optional && " (leave empty if you use question IDs)"}<select name="source" defaultValue={value ?? ""}><option value="">Choose the notes</option>{sources.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>);

/** The text the card comes from: notes from the list, or question IDs. One of the two. */
const oneSource = (ids: string) => (f: HTMLFormElement) => { const from = f.elements.namedItem("source") as HTMLSelectElement, mcq = f.elements.namedItem(ids) as HTMLInputElement; from.setCustomValidity(from.value || mcq.value.trim() ? "" : "the notes or a question ID"); };

export function CardForm({ sources, kinds, initial }: { sources: Opt[]; kinds: Record<string, string>; initial?: CardInitial }) {
  const [kind, setKind] = useState(initial?.kind ?? "qa");
  return (
    <ActionForm action={saveCard} check={oneSource("mcq")} className="form card" aria-label="Flashcard">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <label>Kind of card<select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label>Front<textarea name="front" defaultValue={initial?.front} required maxLength={1000} /><small className="muted">{kind === "cloze" ? "One sentence with _____ where the missing word goes." : "One fact per card."}</small></label>
      <label>Back<textarea name="back" defaultValue={initial?.back} required maxLength={2000} /></label>
      {kind === "image" && <label>Picture{initial?.hasImage && " (choose a file only to replace the current one)"}<input type="file" name="image" data-name="Picture" required={!initial?.hasImage} accept="image/png,image/jpeg,image/webp,image/gif" /></label>}
      <div className="field-row"><Source sources={sources} value={initial?.source} optional /><label>Or a question ID<input name="mcq" defaultValue={initial?.mcq} placeholder="CME-1042" /></label></div>
      <StillNeeded done="Ready." />
      <div className="inline-form">{!initial?.live && <SubmitButton className="btn-ghost" busy="Saving…" name="intent" value="draft" complete>Save as draft</SubmitButton>}<SubmitButton className="btn-primary" busy="Sending…" name="intent" value="submit" complete>Send for checking</SubmitButton></div>
      {initial?.live && <p className="muted">Students stop seeing this card until someone else has checked the change. Their review dates are kept.</p>}
    </ActionForm>);
}

export function DraftForm({ sources }: { sources: Opt[] }) {
  return (
    <ActionForm action={draftWithAi} check={oneSource("mcqs")} className="form card" aria-label="Draft with AI">
      <h2>Draft cards with AI</h2><p className="muted">The AI drafts only from the text you choose. Every draft must be read and then checked by a second person before students see it.</p>
      <Source sources={sources} optional />
      <div className="field-row"><label>From page (optional)<input name="from" type="number" min={1} /></label><label>To page (optional)<input name="to" type="number" min={1} /></label></div>
      <label>Or question IDs, up to 10<input name="mcqs" placeholder="CME-1042, CME-1043" /><small className="muted">Uses the explanations of these questions.</small></label>
      <StillNeeded done="Ready." />
      <SubmitButton className="btn-primary" busy="Drafting, up to a minute" complete>Draft cards</SubmitButton>
    </ActionForm>);
}

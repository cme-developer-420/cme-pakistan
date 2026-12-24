"use client";

import { useState } from "react";
import { ActionForm, StillNeeded, SubmitButton } from "@/components/Form";
import type { TopicOption } from "@/lib/admin/hierarchy";
import { TopicSelect } from "../TopicSelect";
import { saveCard } from "./actions";

type Opt = { value: string; label: string };
export type CardInitial = { id: string; kind: string; front: string; back: string; topic: string; source: string; mcq: string; image?: string; live: boolean };

export function CardForm({ topics, topic, sources, kinds, initial }: { topics: TopicOption[]; topic?: string; sources: Opt[]; kinds: Record<string, string>; initial?: CardInitial }) {
  const [kind, setKind] = useState(initial?.kind ?? "qa");
  return (
    <ActionForm action={saveCard} bigFiles="/admin/content/upload" className="form card" aria-label="Flashcard">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TopicSelect topics={topics} value={initial?.topic ?? topic} />
      <label>Kind of card<select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label>Front<textarea name="front" defaultValue={initial?.front} required maxLength={1000} /><small className="muted">{kind === "cloze" ? "One sentence with _____ where the missing word goes." : "One fact per card."}</small></label>
      <label>Back<textarea name="back" defaultValue={initial?.back} required maxLength={2000} /></label>
      <div className="pic-field">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {initial?.image && <img src={initial.image} alt="The picture used now" />}
        <label>{`Picture${kind === "image" ? "" : " (optional)"}${initial?.image ? ". Choose a file to replace this one." : ""}`}<input type="file" name="image" data-name="Picture" required={kind === "image" && !initial?.image} accept="image/png,image/jpeg,image/webp,image/gif" /></label>
        {initial?.image && kind !== "image" && <label className="check"><input type="checkbox" name="remove_image" /> Remove this picture</label>}</div>
      <fieldset className="opt-edit"><legend><b>Where it comes from</b> (optional)</legend><p className="muted">Students get a link to it, and the card is marked for another check when it changes.</p>
        <div className="field-row"><label>Notes of the same topic<select name="source" defaultValue={initial?.source ?? ""}><option value="">None</option>{sources.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label><label>Or a question ID<input name="mcq" defaultValue={initial?.mcq} placeholder="CME-1042" /></label></div></fieldset>
      <StillNeeded done="Ready." />
      <div className="inline-form">{!initial?.live && <SubmitButton className="btn-ghost" busy="Saving…" name="intent" value="draft" complete>Save as draft</SubmitButton>}<SubmitButton className="btn-primary" busy="Sending…" name="intent" value="submit" complete>Send for checking</SubmitButton></div>
      {initial?.live && <p className="muted">Students stop seeing this card until the change is checked and published. Their review dates are kept.</p>}
    </ActionForm>);
}

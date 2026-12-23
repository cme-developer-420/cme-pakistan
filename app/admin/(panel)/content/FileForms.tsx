"use client";

import { ActionForm, StillNeeded, SubmitButton } from "@/components/Form";
import type { TopicOption } from "@/lib/admin/hierarchy";
import type { NOTE_KIND, NoteKind } from "@/lib/student/catalog";
import { createNote, saveNote } from "./files";

type Now = { id?: string; title?: string; kind?: NoteKind; topic?: string; live?: boolean };

/** One form for a new note and for changing one: its kind, its one topic, its title and its PDF. */
export function NoteForm({ topics, kinds, now }: { topics: TopicOption[]; kinds: typeof NOTE_KIND; now: Now }) {
  const groups = [...new Set(topics.map((t) => t.group))];
  return (
    <ActionForm className="form card" action={now.id ? saveNote : createNote}>
      {now.id && <input type="hidden" name="id" value={now.id} />}
      <fieldset className="kind-pick" data-name="Kind of notes"><legend>Kind of notes</legend>{(Object.entries(kinds) as [NoteKind, string][]).map(([k, l]) => <label key={k} className="check"><input type="radio" name="kind" value={k} defaultChecked={k === now.kind} required />{l}</label>)}</fieldset>
      <label>Topic<select name="topic" defaultValue={now.topic ?? ""} required><option value="" disabled>Choose a topic</option>{groups.map((g) => <optgroup key={g} label={g}>{topics.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.hidden ? `${t.title} (hidden)` : t.title}</option>)}</optgroup>)}</select></label>
      <label>Title<input name="title" defaultValue={now.title} required maxLength={200} /></label>
      <label>{now.id ? "New PDF (leave empty to keep the current one)" : "PDF file (a text PDF, not pictures of pages)"}<input type="file" name="file" data-name="PDF file" accept="application/pdf" required={!now.id} /></label>
      <StillNeeded done={now.id ? "" : "Ready to be sent for checking."} />
      {now.id ? <>{now.live && <p className="muted">Students keep seeing the current notes until someone else checks and publishes this change.</p>}<SubmitButton className="btn-primary" busy={now.live ? "Sending…" : "Saving…"} complete>{now.live ? "Send the change for checking" : "Save changes"}</SubmitButton></>
        : <div className="inline-form"><SubmitButton className="btn-ghost" busy="Uploading…" name="intent" value="draft" complete>Save as draft</SubmitButton><SubmitButton className="btn-primary" busy="Uploading…" name="intent" value="submit" complete>Send for checking</SubmitButton></div>}
    </ActionForm>
  );
}

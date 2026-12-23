"use client";

import { startTransition, useActionState } from "react";
import type { TopicOption } from "@/lib/admin/hierarchy";
import type { NOTE_KIND, NoteKind } from "@/lib/student/catalog";
import { createNote, saveNote, type FileMsg } from "./files";

type Now = { id?: string; title?: string; kind?: NoteKind; topic?: string; live?: boolean };

/** One form for a new note and for changing one: its kind, its one topic, its title and its PDF. */
export function NoteForm({ topics, kinds, now }: { topics: TopicOption[]; kinds: typeof NOTE_KIND; now: Now }) {
  const [m, action, pending] = useActionState<FileMsg, FormData>(now.id ? saveNote : createNote, {});
  const groups = [...new Set(topics.map((t) => t.group))];
  return (
    <form className="form card" action={action} onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => action(fd)); /* what was typed stays when something is wrong */ }}>
      {now.id && <input type="hidden" name="id" value={now.id} />}
      <fieldset className="kind-pick"><legend>Kind of notes</legend>{(Object.entries(kinds) as [NoteKind, string][]).map(([k, l]) => <label key={k} className="check"><input type="radio" name="kind" value={k} defaultChecked={k === now.kind} required />{l}</label>)}</fieldset>
      <label>Topic<select name="topic" defaultValue={now.topic ?? ""} required><option value="" disabled>Choose a topic</option>{groups.map((g) => <optgroup key={g} label={g}>{topics.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.hidden ? `${t.title} (hidden)` : t.title}</option>)}</optgroup>)}</select></label>
      <label>Title<input name="title" defaultValue={now.title} required maxLength={200} /></label>
      <label>{now.id ? "New PDF (leave empty to keep the current one)" : "PDF file (a text PDF, not pictures of pages)"}<input type="file" name="file" accept="application/pdf" required={!now.id} /></label>
      {m.error && <p className="error" role="alert">{m.error}</p>}
      {now.id ? <>{now.live && <p className="muted">Students keep seeing the current notes until someone else checks and publishes this change.</p>}<button className="btn-primary" disabled={pending}>{pending ? "Saving…" : now.live ? "Send the change for checking" : "Save changes"}</button></>
        : <div className="inline-form"><button className="btn-ghost" name="intent" value="draft" disabled={pending}>Save as draft</button><button className="btn-primary" style={{ padding: "0 24px" }} name="intent" value="submit" disabled={pending}>{pending ? "Uploading…" : "Send for checking"}</button></div>}
    </form>
  );
}

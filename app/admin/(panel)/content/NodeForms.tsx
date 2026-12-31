"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { deleteTopic, moveTopic, saveObjectives, saveTopic, type Msg } from "./actions";

const note = (m: Msg) => (m.error ? <span className="error" role="alert">{m.error}</span> : m.ok ? <span className="status-ok" role="status">{m.ok}</span> : null);
type Editor = { subject?: string; id?: string; title?: string; status?: string; first?: boolean; last?: boolean };

/** One line for one topic: its name, shown or hidden, its place in the order, and delete. Without an id it adds a new one to `subject`. */
export function TopicEditor(p: Editor) {
  const [m, action] = useActionState<Msg, FormData>(saveTopic, {});
  const [mm, moveAction] = useActionState<Msg, FormData>(moveTopic, {});
  const [dm, delAction] = useActionState<Msg, FormData>(deleteTopic, {});
  const name = p.id ? `Name of ${p.title}` : "Name of the new topic";
  const same = <input type="hidden" name="id" value={p.id ?? ""} />;
  return (
    <div className="node-line">
      <form action={action} className="inline-form node-form">
        {p.id ? same : <input type="hidden" name="subject_id" value={p.subject} />}
        <input name="title" defaultValue={p.title} placeholder={p.id ? undefined : name} aria-label={name} required maxLength={200} />
        {p.id && <input type="hidden" name="was" value={p.status ?? "active"} />}
        {p.id && <select name="status" defaultValue={p.status ?? "active"} aria-label="Shown to students?"><option value="active">Shown</option><option value="hidden">Hidden</option></select>}
        <SubmitButton className="btn-ghost" busy={p.id ? "Saving…" : "Adding…"}>{p.id ? "Save" : "Add topic"}</SubmitButton>
      </form>
      {p.id && !(p.first && p.last) && (
        <form action={moveAction} className="inline-form move">{same}
          <SubmitButton busy={null} className="icon-btn boxed" name="dir" value="up" disabled={p.first} aria-label={`Move ${p.title} up`} title="Move up"><Icon name="down" size={18} /></SubmitButton>
          <SubmitButton busy={null} className="icon-btn boxed" name="dir" value="down" disabled={p.last} aria-label={`Move ${p.title} down`} title="Move down"><Icon name="down" size={18} /></SubmitButton></form>)}
      {p.id && (
        <form action={delAction} className="inline-form">{same}
          <ConfirmButton className="btn-danger" busy="Deleting…" ask={{ title: `Delete “${p.title}” for good?`, text: "This works only when nothing is inside it, and it cannot be undone.", yes: "Delete", danger: true }}>Delete</ConfirmButton></form>)}
      {note(m)}{note(mm)}{note(dm)}
    </div>
  );
}

export function ObjectivesEditor({ id, objectives }: { id: string; objectives: string[] }) {
  const [m, action] = useActionState<Msg, FormData>(saveObjectives, {});
  return (
    <form action={action} className="form">
      <input type="hidden" name="id" value={id} />
      <label>Learning objectives (one per line)
        <textarea name="objectives" defaultValue={objectives.join("\n")} />
      </label>
      <div className="inline-form"><SubmitButton className="btn-ghost" busy="Saving…">Save objectives</SubmitButton>{note(m)}</div>
    </form>
  );
}

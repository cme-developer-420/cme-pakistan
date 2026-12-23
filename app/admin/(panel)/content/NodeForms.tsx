"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { deleteNode, moveNode, saveNode, saveObjectives, type Msg } from "./actions";

const note = (m: Msg) => (m.error ? <span className="error" role="alert">{m.error}</span> : m.ok ? <span className="status-ok" role="status">{m.ok}</span> : null);
type Editor = { level: string; id?: string; parentId?: string; title?: string; status?: string; addLabel?: string; canDelete?: boolean; first?: boolean; last?: boolean };

/** One line for one item of the structure: its name, shown or hidden, its place in the order, and delete. Without an id it adds a new one. */
export function NodeEditor(p: Editor) {
  const [m, action] = useActionState<Msg, FormData>(saveNode, {});
  const [mm, moveAction] = useActionState<Msg, FormData>(moveNode, {});
  const [dm, delAction] = useActionState<Msg, FormData>(deleteNode, {});
  const name = p.addLabel ? `Name of the new ${p.level}` : `Name of ${p.title}`;
  const same = <><input type="hidden" name="level" value={p.level} /><input type="hidden" name="id" value={p.id ?? ""} /></>;
  return (
    <div className="node-line">
      <form action={action} className="inline-form node-form">
        {same}{p.parentId && <input type="hidden" name="parent_id" value={p.parentId} />}
        <input name="title" defaultValue={p.title} placeholder={p.addLabel ? name : undefined} aria-label={name} required maxLength={200} />
        {p.id && <select name="status" defaultValue={p.status ?? "active"} aria-label="Shown to students?"><option value="active">Shown</option><option value="hidden">Hidden</option></select>}
        <SubmitButton className="btn-ghost" busy={p.addLabel ? "Adding…" : "Saving…"}>{p.addLabel ?? "Save"}</SubmitButton>
      </form>
      {p.id && !(p.first && p.last) && p.level !== "year" && (
        <form action={moveAction} className="inline-form move">{same}
          <SubmitButton busy={null} className="icon-btn boxed" name="dir" value="up" disabled={p.first} aria-label={`Move ${p.title} up`} title="Move up"><Icon name="down" size={18} /></SubmitButton>
          <SubmitButton busy={null} className="icon-btn boxed" name="dir" value="down" disabled={p.last} aria-label={`Move ${p.title} down`} title="Move down"><Icon name="down" size={18} /></SubmitButton></form>)}
      {p.id && p.canDelete && (
        <form action={delAction} className="inline-form">{same}
          <ConfirmButton className="btn-danger" busy="Deleting…" message={`Delete “${p.title}” for good? This works only when nothing is inside it.`}>Delete</ConfirmButton></form>)}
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

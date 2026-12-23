"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";
import { deleteNode, moveNode, saveNode, saveObjectives, type Msg } from "./actions";

const note = (m: Msg) => (m.error ? <span className="error" role="alert">{m.error}</span> : m.ok ? <span className="status-ok" role="status">{m.ok}</span> : null);
type Editor = { level: string; id?: string; parentId?: string; title?: string; status?: string; addLabel?: string; canDelete?: boolean; first?: boolean; last?: boolean };

/** One line for one item of the structure: its name, shown or hidden, its place in the order, and delete. Without an id it adds a new one. */
export function NodeEditor(p: Editor) {
  const [m, action, pending] = useActionState<Msg, FormData>(saveNode, {});
  const [mm, moveAction, moving] = useActionState<Msg, FormData>(moveNode, {});
  const [dm, delAction, deleting] = useActionState<Msg, FormData>(deleteNode, {});
  const name = p.addLabel ? `Name of the new ${p.level}` : `Name of ${p.title}`;
  const same = <><input type="hidden" name="level" value={p.level} /><input type="hidden" name="id" value={p.id ?? ""} /></>;
  return (
    <div className="node-line">
      <form action={action} className="inline-form node-form">
        {same}{p.parentId && <input type="hidden" name="parent_id" value={p.parentId} />}
        <input name="title" defaultValue={p.title} placeholder={p.addLabel ? name : undefined} aria-label={name} required maxLength={200} />
        {p.id && <select name="status" defaultValue={p.status ?? "active"} aria-label="Shown to students?"><option value="active">Shown</option><option value="hidden">Hidden</option></select>}
        <button className="btn-ghost" disabled={pending}>{p.addLabel ?? "Save"}</button>
      </form>
      {p.id && !(p.first && p.last) && p.level !== "year" && (
        <form action={moveAction} className="inline-form move">{same}
          <button className="icon-btn boxed" name="dir" value="up" disabled={moving || p.first} aria-label={`Move ${p.title} up`} title="Move up"><Icon name="down" size={18} /></button>
          <button className="icon-btn boxed" name="dir" value="down" disabled={moving || p.last} aria-label={`Move ${p.title} down`} title="Move down"><Icon name="down" size={18} /></button></form>)}
      {p.id && p.canDelete && (
        <form action={delAction} className="inline-form">{same}
          <ConfirmButton className="btn-danger" disabled={deleting} message={`Delete “${p.title}” for good? This works only when nothing is inside it.`}>Delete</ConfirmButton></form>)}
      {note(m)}{note(mm)}{note(dm)}
    </div>
  );
}

export function ObjectivesEditor({ id, objectives }: { id: string; objectives: string[] }) {
  const [m, action, pending] = useActionState<Msg, FormData>(saveObjectives, {});
  return (
    <form action={action} className="form">
      <input type="hidden" name="id" value={id} />
      <label>Learning objectives (one per line)
        <textarea name="objectives" defaultValue={objectives.join("\n")} />
      </label>
      <div className="inline-form"><button className="btn-ghost" disabled={pending}>Save objectives</button>{note(m)}</div>
    </form>
  );
}

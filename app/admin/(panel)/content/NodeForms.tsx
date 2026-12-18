"use client";

import { useActionState } from "react";
import { deleteNode, saveNode, saveObjectives, type Msg } from "./actions";

const note = (m: Msg) => (m.error ? <span className="error" role="alert">{m.error}</span> : m.ok ? <span className="status-ok">{m.ok}</span> : null);

export function NodeEditor(p: { level: string; id?: string; parentId?: string; title?: string; position?: number; status?: string; addLabel?: string; canDelete?: boolean }) {
  const [m, action, pending] = useActionState<Msg, FormData>(saveNode, {});
  const [dm, delAction] = useActionState<Msg, FormData>(deleteNode, {});
  return (
    <div>
      <form action={action} className="inline-form">
        <input type="hidden" name="level" value={p.level} />
        {p.id && <input type="hidden" name="id" value={p.id} />}
        {p.parentId && <input type="hidden" name="parent_id" value={p.parentId} />}
        <input name="title" defaultValue={p.title} placeholder={p.addLabel ?? "Name"} aria-label="Name" required maxLength={200} style={{ minHeight: 40, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 8 }} />
        <input name="position" type="number" min={0} defaultValue={p.position ?? 0} aria-label="Order" style={{ width: 70, minHeight: 40, border: "1px solid var(--border)", borderRadius: 8, padding: "0 8px" }} />
        {p.id && (
          <select name="status" defaultValue={p.status ?? "active"} aria-label="Shown to students?" style={{ minHeight: 40 }}>
            <option value="active">Shown</option><option value="hidden">Hidden</option>
          </select>
        )}
        <button className="btn-ghost" disabled={pending}>{p.id ? "Save" : (p.addLabel ?? "Add")}</button>
        {note(m)}
      </form>
      {p.id && p.canDelete && (
        <form action={delAction} className="inline-form" style={{ marginTop: 4 }} onSubmit={(e) => { if (!confirm("Delete this for good? Only possible when nothing is inside it.")) e.preventDefault(); }}>
          <input type="hidden" name="level" value={p.level} /><input type="hidden" name="id" value={p.id} />
          <button className="btn-danger">Delete</button>{note(dm)}
        </form>
      )}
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

"use client";

import { useActionState, useState } from "react";
import { createChapter, createNote, replaceFile, saveTicks, type FileMsg } from "./files";

const Err = ({ m }: { m: FileMsg }) => (m.error ? <p className="error" role="alert">{m.error}</p> : null);

export function NoteForm({ topics }: { topics: string[] }) {
  const [m, action, pending] = useActionState<FileMsg, FormData>(createNote, {});
  return (
    <form action={action} className="form card">
      <label>Kind<select name="kind" defaultValue="lecture"><option value="lecture">Lecture notes (one PDF for one topic)</option><option value="revision">Revision notes (topic optional)</option></select></label>
      <label>Topic<input name="topic" list="tl" autoComplete="off" /><datalist id="tl">{topics.map((t) => <option key={t} value={t} />)}</datalist></label>
      <label>Title<input name="title" required maxLength={200} /></label>
      <label>PDF file (a text/document PDF, not pictures of pages)<input type="file" name="file" accept="application/pdf" required /></label>
      <Err m={m} />
      <div className="inline-form">
        <button className="btn-ghost" name="intent" value="draft" disabled={pending}>Save as draft</button>
        <button className="btn-primary" style={{ padding: "0 24px" }} name="intent" value="submit" disabled={pending}>{pending ? "Uploading…" : "Send for checking"}</button>
      </div>
    </form>
  );
}

type Tick = { label: string; from: number | ""; to: number | "" };

export function TickRows({ topics, initial = [] }: { topics: string[]; initial?: Tick[] }) {
  const [rows, setRows] = useState<Tick[]>(initial.length ? initial : [{ label: "", from: "", to: "" }]);
  return (
    <fieldset style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
      <legend><b>Which topics does this chapter cover?</b></legend>
      <datalist id="tl2">{topics.map((t) => <option key={t} value={t} />)}</datalist>
      {rows.map((r, i) => (
        <div key={i} className="field-row" style={{ gridTemplateColumns: "3fr 1fr 1fr", marginBottom: 8 }}>
          <input name="tt_label" list="tl2" placeholder="Topic" defaultValue={r.label} autoComplete="off" aria-label="Topic" />
          <input name="tt_from" type="number" min={1} placeholder="From page" defaultValue={r.from} aria-label="From page" />
          <input name="tt_to" type="number" min={1} placeholder="To page" defaultValue={r.to} aria-label="To page" />
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => setRows([...rows, { label: "", from: "", to: "" }])}>Add another topic</button>
      <p className="muted">Students see only these pages inside each topic — never the whole book.</p>
    </fieldset>
  );
}

export function ChapterForm({ topics }: { topics: string[] }) {
  const [m, action, pending] = useActionState<FileMsg, FormData>(createChapter, {});
  return (
    <form action={action} className="form card">
      <label>Chapter title<input name="title" required maxLength={200} /></label>
      <label>Chapter PDF (uploaded once)<input type="file" name="file" accept="application/pdf" required /></label>
      <TickRows topics={topics} />
      <Err m={m} />
      <div className="inline-form">
        <button className="btn-ghost" name="intent" value="draft" disabled={pending}>Save as draft</button>
        <button className="btn-primary" style={{ padding: "0 24px" }} name="intent" value="submit" disabled={pending}>{pending ? "Uploading…" : "Send for checking"}</button>
      </div>
    </form>
  );
}

export function TicksEditor({ id, topics, initial }: { id: string; topics: string[]; initial: Tick[] }) {
  const [m, action, pending] = useActionState<FileMsg, FormData>(saveTicks, {});
  return (
    <form action={action} className="form card">
      <input type="hidden" name="id" value={id} />
      <TickRows topics={topics} initial={initial} />
      <Err m={m} />
      <button className="btn-primary" disabled={pending}>Save topics and pages</button>
    </form>
  );
}

export function ReplaceForm({ id, table, published }: { id: string; table: "notes" | "chapters"; published: boolean }) {
  const [m, action, pending] = useActionState<FileMsg, FormData>(replaceFile, {});
  return (
    <form action={action} className="form card">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="table" value={table} />
      <label>Upload a new PDF to replace this one<input type="file" name="file" accept="application/pdf" required /></label>
      {published && <p className="muted">Students keep the current file until someone else checks and publishes the change.</p>}
      <Err m={m} />
      <button className="btn-ghost" disabled={pending}>{pending ? "Uploading…" : "Replace file"}</button>
    </form>
  );
}

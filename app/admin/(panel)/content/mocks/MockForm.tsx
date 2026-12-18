"use client";

import { useActionState } from "react";
import { createMock, type MockMsg } from "./actions";

export function MockForm({ scopes, defCount, defMinutes }: { scopes: string[]; defCount: string; defMinutes: string }) {
  const [m, action, pending] = useActionState<MockMsg, FormData>(createMock, {});
  return (
    <form action={action} className="form card">
      <h2 style={{ fontSize: 20 }}>New mock exam</h2>
      <label>Name<input name="title" required maxLength={200} /></label>
      <label>Scope (block, module or subject)<input name="scope" list="scopes" autoComplete="off" /><datalist id="scopes">{scopes.map((s) => <option key={s} value={s} />)}</datalist></label>
      <div className="field-row">
        <label>Number of questions (default {defCount})<input name="count" type="number" min={1} max={300} defaultValue={defCount} required /></label>
        <label>Time in minutes (default {defMinutes})<input name="minutes" type="number" min={1} max={600} defaultValue={defMinutes} required /></label>
      </div>
      <label>How to choose questions
        <select name="method" defaultValue="auto"><option value="auto">Pick at random from published questions in the scope</option><option value="manual">I will list the question IDs</option></select>
      </label>
      <label>Question IDs (only for “I will list”, e.g. CME-1001, CME-1002)<textarea name="ids" /></label>
      {m.error && <p className="error" role="alert">{m.error}</p>}
      <div className="inline-form">
        <button className="btn-ghost" name="intent" value="draft" disabled={pending}>Save as draft</button>
        <button className="btn-primary" style={{ padding: "0 24px" }} name="intent" value="submit" disabled={pending}>Send for checking</button>
      </div>
    </form>
  );
}

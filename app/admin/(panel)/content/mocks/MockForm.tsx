"use client";

import { ActionForm, StillNeeded, SubmitButton } from "@/components/Form";
import { createMock } from "./actions";

export function MockForm({ scopes, defCount, defMinutes }: { scopes: string[]; defCount: string; defMinutes: string }) {
  const check = (f: HTMLFormElement) => { const ids = f.elements.namedItem("ids") as HTMLTextAreaElement; ids.setCustomValidity((f.elements.namedItem("method") as HTMLSelectElement).value === "manual" && !ids.value.trim() ? "the question IDs" : ""); };
  return (
    <ActionForm action={createMock} check={check} className="form card">
      <h2>New mock exam</h2>
      <label>Name<input name="title" required maxLength={200} /></label>
      <label>Scope (block, module or subject)<input name="scope" list="scopes" autoComplete="off" /><datalist id="scopes">{scopes.map((s) => <option key={s} value={s} />)}</datalist></label>
      <div className="field-row">
        <label>{`Number of questions (default ${defCount})`}<input name="count" type="number" min={1} max={300} defaultValue={defCount} required /></label>
        <label>{`Time in minutes (default ${defMinutes})`}<input name="minutes" type="number" min={1} max={600} defaultValue={defMinutes} required /></label>
      </div>
      <label>How to choose questions
        <select name="method" defaultValue="auto"><option value="auto">Pick at random from published questions in the scope</option><option value="manual">I will list the question IDs</option></select>
      </label>
      <label>Question IDs (only for “I will list”, e.g. CME-1001, CME-1002)<textarea name="ids" /></label>
      <StillNeeded done="Ready to be sent for checking." />
      <div className="inline-form">
        <SubmitButton className="btn-ghost" busy="Saving…" name="intent" value="draft" complete>Save as draft</SubmitButton>
        <SubmitButton className="btn-primary" busy="Sending…" name="intent" value="submit" complete>Send for checking</SubmitButton>
      </div>
    </ActionForm>
  );
}

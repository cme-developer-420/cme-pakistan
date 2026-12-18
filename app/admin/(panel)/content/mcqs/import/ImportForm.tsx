"use client";

import { useActionState } from "react";
import { commitImport, previewImport, type PreviewState } from "./actions";

export function ImportForm() {
  const [pv, pvAction, pvPending] = useActionState<PreviewState, FormData>(previewImport, {});
  const [done, doneAction, donePending] = useActionState<PreviewState, FormData>(commitImport, {});
  const good = pv.rows?.filter((r) => r.problems.length === 0).length ?? 0;
  return (
    <div className="stack">
      <form action={pvAction} className="card form">
        <p>Columns needed: <code>topic, question, option_a, option_b, option_c, option_d, (option_e), correct, explanation_a … explanation_d, (explanation_e), (difficulty), (source)</code>. Use the topic’s full path or its exact name. <b>Nothing is published automatically</b> — good rows become drafts.</p>
        <label>Excel (.xlsx) or CSV file<input type="file" name="file" accept=".xlsx,.csv" required /></label>
        <button className="btn-primary" disabled={pvPending}>{pvPending ? "Checking…" : "Check the file"}</button>
        {pv.error && <p className="error" role="alert">{pv.error}</p>}
      </form>
      {pv.rows && (
        <section className="card">
          <h2 style={{ fontSize: 20 }}>{good} of {pv.rows.length} rows are fine</h2>
          <div className="table-wrap"><table className="t"><thead><tr><th>Row</th><th>Question</th><th>Problem</th></tr></thead><tbody>
            {pv.rows.map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.stem.slice(0, 80)}</td><td className={r.problems.length ? "error" : "status-ok"}>{r.problems.join("; ") || "OK"}</td></tr>)}
          </tbody></table></div>
          {!done.imported && good > 0 && (
            <form action={doneAction} className="inline-form" style={{ marginTop: 12 }}>
              <input type="hidden" name="sheet" value={pv.sheetJson} /><input type="hidden" name="filename" value={pv.filename} />
              <button className="btn-primary" style={{ padding: "0 20px" }} disabled={donePending}>Import the {good} good rows as drafts (skip the rest)</button>
            </form>
          )}
          {done.error && <p className="error" role="alert">{done.error}</p>}
          {done.imported ? <p className="status-ok">Imported {done.imported} drafts, skipped {done.skipped}. They now need to be sent for checking.</p> : null}
        </section>
      )}
    </div>
  );
}

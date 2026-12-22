"use client";

import { useState } from "react";

/** Copies one account line. Falls back to a plain message when the browser refuses clipboard access. */
export function CopyButton({ value, what }: { value: string; what: string }) {
  const [state, setState] = useState<"" | "done" | "no">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setState("done"); } catch { setState("no"); }
    setTimeout(() => setState(""), 2200);
  };
  return <button type="button" className="copy" data-done={state === "done" || undefined} aria-label={`Copy ${what}`} onClick={copy}><span aria-live="polite">{state === "done" ? "Copied" : state === "no" ? "Select and copy" : "Copy"}</span></button>;
}

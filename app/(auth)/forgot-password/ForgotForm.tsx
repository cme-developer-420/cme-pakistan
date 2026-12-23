"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { requestReset, type FormState } from "../actions";
import { Field } from "../Field";

export function ForgotNotice() {
  return useSearchParams().get("error") === "expired"
    ? <p className="notice" role="status">That reset link has expired or was already used. Ask for a new one below.</p> : null;
}

export function ForgotForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestReset, {});
  if (state.sent) return <p className="notice ok" role="status">{`If ${state.email ?? ""} has an account, a reset link is on its way. Open it on this device, and check spam if it takes more than a few minutes.`}</p>;
  return (
    <form action={action} className="form">
      <Field label="Email" icon="mail" name="email" type="email" autoComplete="email" required placeholder="you@example.com" defaultValue={state.email} hint="We send a link to choose a new password." />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}

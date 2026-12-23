"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login, type FormState } from "../actions";
import { Field, PasswordField } from "../Field";

const NOTICES: Record<string, string> = {
  suspended: "This account is suspended. Please use “Talk to a real person” to contact CME.",
  device_signed_out: "You were signed out because this device was replaced by a newer one.",
};

/** Read in the browser so /login itself can be a static, prerendered page. */
export function LoginNotice() {
  const q = useSearchParams(), error = q.get("error");
  if (q.get("done") === "password") return <p className="notice ok" role="status">Your new password is saved. Log in with it.</p>;
  return error && NOTICES[error] ? <p className="notice" role="status">{NOTICES[error]}</p> : null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={action} className="form">
      <Field label="Email" icon="mail" name="email" type="email" autoComplete="email" required placeholder="you@example.com" defaultValue={state.email} />
      <PasswordField autoComplete="current-password" placeholder="Your password" />
      <Link href="/forgot-password" className="forgot">Forgot password?</Link>
      {state.deviceClass && (
        <label className="check">
          <input type="checkbox" name="replace" />
          {`Sign out my other ${state.deviceClass === "laptop" ? "laptop" : "mobile/iPad"} and use this device`}
        </label>
      )}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
    </form>
  );
}

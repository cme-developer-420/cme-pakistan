"use client";

import { useActionState } from "react";
import { login, type FormState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={action} className="form">
      <label>Email<input name="email" type="email" autoComplete="email" required defaultValue={state.email} /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {state.deviceClass && (
        <label className="check">
          <input type="checkbox" name="replace" />
          Sign out my other {state.deviceClass === "laptop" ? "laptop" : "mobile/iPad"} and use this device
        </label>
      )}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import { login, type FormState } from "../actions";

const NOTICES: Record<string, string> = {
  suspended: "This account is suspended. Please use “Talk to a real person” to contact CME.",
  device_signed_out: "You were signed out because this device was replaced by a newer one.",
};

/** Read in the browser so /login itself can be a static, prerendered page. */
export function LoginNotice() {
  const error = useSearchParams().get("error");
  return error && NOTICES[error] ? <p className="notice" role="status">{NOTICES[error]}</p> : null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="form">
      <label>Email address
        <span className="field"><Icon name="mail" size={20} /><input name="email" type="email" autoComplete="email" required placeholder="Enter your email" defaultValue={state.email} /></span>
      </label>
      <label>Password
        <span className="field">
          <Icon name="lock" size={20} />
          <input name="password" type={show ? "text" : "password"} autoComplete="current-password" required placeholder="Enter your password" />
          <button type="button" className="reveal" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow((s) => !s)}>
            <Icon name={show ? "eye-off" : "eye"} size={20} />
          </button>
        </span>
      </label>
      {state.deviceClass && (
        <label className="check">
          <input type="checkbox" name="replace" />
          Sign out my other {state.deviceClass === "laptop" ? "laptop" : "mobile/iPad"} and use this device
        </label>
      )}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Logging in…" : <>Log in <Icon name="arrow" size={20} /></>}</button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { signup, type FormState } from "../actions";
import { YEARS } from "@/lib/auth/validate";

export function SignupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signup, {});
  return (
    <form action={action} className="form">
      <label>Full name<input name="name" autoComplete="name" required maxLength={120} /></label>
      <label>Email<input name="email" type="email" autoComplete="email" required defaultValue={state.email} /></label>
      <div className="form-row">
        <label>WhatsApp number<input name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" required placeholder="03xx xxxxxxx" /></label>
        <label>Year
        <select name="year" required defaultValue="">
          <option value="" disabled>Choose your year</option>
          {YEARS.map((y) => <option key={y}>{y}</option>)}
        </select>
        </label>
      </div>
      <div className="form-row">
        <label>College<input name="college" required maxLength={160} /></label>
        <label>University<input name="university" required maxLength={160} /></label>
      </div>
      <label>Password<input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Creating…" : "Create account"}</button>
    </form>
  );
}

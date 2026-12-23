"use client";

import { SubmitButton } from "@/components/Form";
import { useActionState } from "react";
import { Icon } from "@/components/Icon";
import { PASSWORD_RULE, YEARS } from "@/lib/auth/validate";
import { signup, type FormState } from "../actions";
import { Field, PasswordField } from "../Field";

export function SignupForm() {
  const [state, action] = useActionState<FormState, FormData>(signup, {});
  return (
    <form action={action} className="form">
      <Field label="Full name" icon="user" name="name" autoComplete="name" required maxLength={120} placeholder="Your full name" />
      <Field label="Email" icon="mail" name="email" type="email" autoComplete="email" required placeholder="you@example.com" defaultValue={state.email} />
      <div className="form-row">
        <Field label="WhatsApp number" icon="phone" name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" required placeholder="03xx xxxxxxx" />
        <label>Year
          <span className="field"><Icon name="cap" size={18} />
            <select name="year" required defaultValue="">
              <option value="" disabled>Choose</option>
              {YEARS.map((y) => <option key={y}>{y}</option>)}
            </select></span>
        </label>
      </div>
      <div className="form-row">
        <Field label="College" icon="building" name="college" required maxLength={160} placeholder="Your college" />
        <Field label="University" icon="building" name="university" required maxLength={160} placeholder="Your university" />
      </div>
      <PasswordField autoComplete="new-password" minLength={8} maxLength={72} placeholder="Choose a password" hint={PASSWORD_RULE} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <SubmitButton className="btn-primary" busy="Creating your account…">Create account</SubmitButton>
      <p className="auth-safe"><Icon name="shield" size={18} /><span>Your details are used only to run your CME account. Only the CME team can see your number, and it is never shown to other students.</span></p>
    </form>
  );
}

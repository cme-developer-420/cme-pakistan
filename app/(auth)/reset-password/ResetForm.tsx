"use client";

import { SubmitButton } from "@/components/Form";
import { useActionState } from "react";
import { PASSWORD_RULE } from "@/lib/auth/validate";
import { setNewPassword, type FormState } from "../actions";
import { PasswordField } from "../Field";

export function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(setNewPassword, {});
  return (
    <form action={action} className="form">
      <PasswordField label="New password" autoComplete="new-password" minLength={8} maxLength={72} placeholder="Choose a password" hint={`${PASSWORD_RULE} You will log in again on every device.`} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <SubmitButton className="btn-primary" busy="Saving…">Save new password</SubmitButton>
    </form>
  );
}

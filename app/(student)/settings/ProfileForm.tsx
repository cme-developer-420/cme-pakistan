"use client";

import { SubmitButton } from "@/components/Form";
import { useActionState } from "react";
import { saveProfile, type ProfileState } from "@/lib/student/actions";
import { YEARS } from "@/lib/auth/validate";

type Profile = { name: string; whatsapp: string; college: string; university: string; year: string };

export function ProfileForm({ profile, email }: { profile: Profile; email: string }) {
  const [s, action, pending] = useActionState<ProfileState, FormData>(saveProfile, { values: profile });
  const v = s.values;
  return (
    <form action={action} className="form" aria-label="Your profile">
      <label>Full name<input name="name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={v.name} /></label>
      <label>Email<input value={email} readOnly disabled /><small className="muted">You sign in with this email, so it cannot be changed here.</small></label>
      <label>WhatsApp number<input name="whatsapp" required inputMode="tel" autoComplete="tel" maxLength={19} defaultValue={v.whatsapp} /></label>
      <div className="field-row">
        <label>College<input name="college" required maxLength={160} defaultValue={v.college} /></label>
        <label>University<input name="university" required maxLength={160} defaultValue={v.university} /></label>
      </div>
      <label>Year<select key={v.year} name="year" required defaultValue={v.year}>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label>
      <div className="form-end">
        <SubmitButton className="btn-primary" busy="Saving…">Save changes</SubmitButton>
        <span role="status" className={s.error ? "error" : "status-ok"}>{pending ? "" : s.error ?? (s.saved ? "Your changes are saved." : "")}</span>
      </div>
    </form>
  );
}

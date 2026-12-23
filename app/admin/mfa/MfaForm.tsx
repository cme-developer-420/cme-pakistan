"use client";

import { useEffect, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/Form";
import { createBrowser } from "@/lib/supabase/browser";
import { enterCode } from "./actions";

type Setup = { factorId?: string; enroll?: { qr: string; secret: string }; error?: string };
let setupOnce: Promise<Setup> | null = null; // one enrolment per page load (effects can run twice)
const setup = () => (setupOnce ??= (async (): Promise<Setup> => {
  const sb = createBrowser();
  const { data } = await sb.auth.mfa.listFactors();
  const verified = data?.totp.find((f) => f.status === "verified");
  if (verified) return { factorId: verified.id };
  // drop half-finished enrolments (listFactors().totp only lists verified ones; unverified are in .all)
  for (const f of (data?.all ?? []).filter((x) => x.factor_type === "totp" && x.status !== "verified")) await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data: e, error: err } = await sb.auth.mfa.enroll({ factorType: "totp" });
  if (err || !e) return { error: "Could not start the extra check. Make sure MFA (TOTP) is enabled in Supabase." };
  return { factorId: e.id, enroll: { qr: e.totp.qr_code, secret: e.totp.secret } };
})());

export function MfaForm() {
  const [now, setNow] = useState<Setup>({});
  useEffect(() => { let live = true; setup().then((r) => { if (live) setNow(r); }); return () => { live = false; }; }, []);
  return (
    <ActionForm action={enterCode} className="form">
      <input type="hidden" name="factor" value={now.factorId ?? ""} />
      {now.enroll && (
        <>
          <p>1. Scan this picture with your authenticator app.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={now.enroll.qr} alt="Authenticator QR code" width={180} height={180} />
          <p className="muted">Cannot scan? Type this key into the app: <code>{now.enroll.secret}</code></p>
          <p>2. Enter the 6-digit code it shows.</p>
        </>
      )}
      <label>6-digit code<input name="code" className="code-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus /></label>
      <label className="check"><input type="checkbox" name="remember" /><span>Remember this device for 30 days<small>Only on a device that is yours. Changing a role, the payment details or the contact number still asks for a code.</small></span></label>
      {now.error && <p className="error" role="alert">{now.error}</p>}
      <SubmitButton className="btn-primary" busy="Checking…" disabled={!now.factorId}>Continue</SubmitButton>
    </ActionForm>
  );
}

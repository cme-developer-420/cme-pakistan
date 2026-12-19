"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowser } from "@/lib/supabase/browser";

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
  const router = useRouter();
  const [factorId, setFactorId] = useState<string>();
  const [enroll, setEnroll] = useState<{ qr: string; secret: string }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setup().then((r) => { if (!live) return; setFactorId(r.factorId); setEnroll(r.enroll); if (r.error) setError(r.error); });
    return () => { live = false; };
  }, []);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!factorId) return;
    setBusy(true); setError("");
    const sb = createBrowser();
    const { error: err } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (err) return setError("That code is not correct. Try the newest code.");
    router.replace("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="form">
      {enroll && (
        <>
          <p>1. Scan this picture with your authenticator app.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enroll.qr} alt="Authenticator QR code" width={180} height={180} />
          <p className="muted">Cannot scan? Type this key into the app: <code>{enroll.secret}</code></p>
          <p>2. Enter the 6-digit code it shows.</p>
        </>
      )}
      <label>6-digit code
        <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn-primary" disabled={busy || !factorId}>{busy ? "Checking…" : "Continue"}</button>
    </form>
  );
}

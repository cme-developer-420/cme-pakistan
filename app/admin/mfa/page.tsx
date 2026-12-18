import { requireAdmin } from "@/lib/auth/admin";
import { MfaForm } from "./MfaForm";

export const dynamic = "force-dynamic";

export default async function MfaPage() {
  await requireAdmin(undefined, { allowWithoutMfa: true });
  return (
    <div className="auth-wrap">
      <div className="auth-card card">
        <h1>Extra check for the team</h1>
        <p className="muted">Admin accounts need a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy).</p>
        <MfaForm />
      </div>
    </div>
  );
}

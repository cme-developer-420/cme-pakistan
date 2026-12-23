import { SubmitButton } from "@/components/Form";
import { logout } from "@/app/(auth)/actions";
import { Wordmark } from "@/components/Wordmark";
import { requireAdmin } from "@/lib/auth/admin";
import { MfaForm } from "./MfaForm";

export const dynamic = "force-dynamic";

export default async function MfaPage() {
  await requireAdmin(undefined, { allowWithoutMfa: true });
  return (
    <div className="auth-solo">
      <Wordmark width={190} priority />
      <div className="auth-card">
        <h1>Extra check for the team</h1>
        <p className="muted">Admin accounts need a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy).</p>
        <MfaForm />
      </div>
      <form action={logout}><SubmitButton className="link-btn on-navy" busy="Logging out…">Log out</SubmitButton></form>
    </div>
  );
}

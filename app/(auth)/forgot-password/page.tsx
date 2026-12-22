import Link from "next/link";
import { Suspense } from "react";
import { ForgotForm, ForgotNotice } from "./ForgotForm";

export default function ForgotPasswordPage() {
  return (
    <>
      <h1>Reset your password</h1>
      <Suspense fallback={null}><ForgotNotice /></Suspense>
      <ForgotForm />
      <p className="auth-switch"><Link href="/login">Back to log in</Link></p>
    </>
  );
}

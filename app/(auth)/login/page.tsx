import Link from "next/link";
import { Suspense } from "react";
import { LoginForm, LoginNotice } from "./LoginForm";

export default function LoginPage() {
  return (
    <>
      <h1>Log in</h1>
      <Suspense fallback={null}><LoginNotice /></Suspense>
      <LoginForm />
      <p className="auth-switch">New here? <Link href="/signup">Create an account</Link></p>
    </>
  );
}

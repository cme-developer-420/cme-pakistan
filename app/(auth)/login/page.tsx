import Link from "next/link";
import { Suspense } from "react";
import { LoginForm, LoginNotice } from "./LoginForm";

export default function LoginPage() {
  return (
    <>
      <h1>Welcome back</h1>
      <p className="auth-sub">Log in to continue learning.</p>
      <Suspense fallback={null}><LoginNotice /></Suspense>
      <LoginForm />
      <p className="auth-switch"><span>New to Clinicals Made Easy? <Link href="/signup">Create an account</Link></span></p>
    </>
  );
}

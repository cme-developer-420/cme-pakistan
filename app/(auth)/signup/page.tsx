import Link from "next/link";
import { SignupForm } from "./SignupForm";

export default function SignupPage() {
  return (
    <>
      <h1>Create your account</h1>
      <p className="auth-sub">Start with the free preview and upgrade any time.</p>
      <SignupForm />
      <p className="auth-switch"><span>Already have an account? <Link href="/login">Log in</Link></span></p>
    </>
  );
}

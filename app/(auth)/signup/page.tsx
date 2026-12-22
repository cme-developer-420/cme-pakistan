import Link from "next/link";
import { SignupForm } from "./SignupForm";

export default function SignupPage() {
  return (
    <>
      <h1>Create your account</h1>
      <SignupForm />
      <p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p>
    </>
  );
}

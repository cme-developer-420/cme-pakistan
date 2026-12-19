import Link from "next/link";
import { SignupForm } from "./SignupForm";

export default function SignupPage() {
  return (
    <>
      <h1>Create your account</h1>
      <p className="muted">Start with the free preview, then upgrade when you are ready.</p>
      <SignupForm />
      <p className="muted">Already have an account? <Link href="/login"><b>Log in</b></Link></p>
    </>
  );
}

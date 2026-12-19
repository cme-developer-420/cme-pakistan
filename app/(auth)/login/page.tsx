import Link from "next/link";
import { LoginForm } from "./LoginForm";

const NOTICES: Record<string, string> = {
  suspended: "This account is suspended. Please use “Talk to a real person” to contact CME.",
  device_signed_out: "You were signed out because this device was replaced by a newer one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1>Welcome back</h1>
      <p className="auth-sub">Log in to continue learning.</p>
      {error && NOTICES[error] && <p className="notice" role="status">{NOTICES[error]}</p>}
      <LoginForm />
      <p className="auth-switch"><span>New to Clinicals Made Easy? <Link href="/signup">Create an account</Link></span></p>
    </>
  );
}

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
      <h1>Log in</h1>
      {error && NOTICES[error] && <p className="notice" role="status">{NOTICES[error]}</p>}
      <LoginForm />
      <p className="muted">New to CME? <Link href="/signup"><b>Create an account</b></Link></p>
    </>
  );
}

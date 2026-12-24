import Link from "@/components/Link";
import { Wordmark } from "@/components/Wordmark";

/** Any address that does not exist (and everything a visitor may not know exists). */
export default function NotFound() {
  return (
    <main className="auth-solo">
      <Wordmark width={190} />
      <h1>This page is not here</h1>
      <p>The link may be old, or the page may have moved.</p>
      <Link className="btn" href="/">Go to CME Pakistan</Link>
    </main>
  );
}

"use client";

import { Wordmark } from "@/components/Wordmark";

/** Something failed while preparing a page (for example the database did not answer). The student stays signed in. */
export default function ErrorPage() {
  return (
    <main className="auth-solo">
      <Wordmark width={190} />
      <h1>This page did not load</h1>
      <p>Check your connection and try again. Your progress is saved.</p>
      <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>
    </main>
  );
}

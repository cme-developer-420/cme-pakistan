"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { Gate } from "@/components/Gate";
import { buildQuiz, type QuizReply } from "./actions";

/** Sends the choices. They stay as they were when the server says no, for the plan or for the choices themselves. */
export function QuizForm({ children }: { children: ReactNode }) {
  const [reply, action, pending] = useActionState<QuizReply, FormData>(buildQuiz, {}), [seen, setSeen] = useState<QuizReply | null>(null);
  return (
    <form action={action} onSubmit={(e) => { e.preventDefault(); if (pending) return; const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      {reply.error && <p className="error" role="alert">{reply.error}</p>}
      <fieldset disabled={pending} className="split wide-left bare">{children}</fieldset>
      <Gate open={!!reply.gate && reply !== seen} onClose={() => setSeen(reply)} title="Quiz Builder is for paid students">Choose the Monthly or Yearly plan to start this quiz.</Gate>
    </form>);
}

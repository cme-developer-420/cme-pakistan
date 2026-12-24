"use client";

import { startTransition, useActionState, useState } from "react";
import { SubmitButton } from "@/components/Form";
import { Gate } from "@/components/Gate";
import { Icon } from "@/components/Icon";
import { buildQuiz, type QuizConfig, type QuizReply } from "./actions";
import { Choices } from "./Choices";
import { leaves, TopicPicker, type Branch } from "./TopicPicker";

/** The whole form: content at the left, configuration at the right, and the choice in one line with its button, always in reach.
 *  The choices stay as they were when the server says no, for the plan or for the choices themselves. */
export function QuizForm({ tree, start, levels, images }: { tree: Branch[]; start: Partial<QuizConfig>; levels: string[]; images: boolean }) {
  const [reply, action, pending] = useActionState<QuizReply, FormData>(buildQuiz, {}), [seen, setSeen] = useState<QuizReply | null>(null);
  const [on, setOn] = useState(() => new Set(Array.isArray(start.topicIds) ? start.topicIds : [])), [count, setCount] = useState(start.count ?? 20), [mode, setMode] = useState(start.mode ?? "practice");
  const picked = tree.flatMap(leaves).filter((t) => on.has(t.id)), have = picked.reduce((a, t) => a + t.mcqs, 0), all = tree.flatMap(leaves).reduce((a, t) => a + t.mcqs, 0), most = Math.min(100, have || all || 100), few = (n: number, one: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : `${one}s`}`;
  return (
    <form action={action} onSubmit={(e) => { e.preventDefault(); if (pending) return; const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <fieldset disabled={pending} className="split wide-left bare"><TopicPicker tree={tree} on={on} setOn={setOn} /><Choices levels={levels} start={start} images={images} count={count} most={most} setCount={setCount} mode={mode} setMode={setMode} /></fieldset>
      <div className="do-bar" role="group" aria-label="Your quiz"><Icon name="checkfile" size={22} />
        <p aria-live="polite">{reply.error ? <span className="error" role="alert">{reply.error}</span> : picked.length ? <><b>{`${few(Math.min(count || 0, have), "MCQ")} from ${few(picked.length, "topic")}`}</b><span>{`${mode === "tutor" ? "Tutor" : "Practice"} mode, ${few(have, "MCQ")} to draw from`}</span></> : <><b>{on.size ? "No MCQs in this choice" : "Nothing selected yet"}</b><span>{on.size ? "Pick another subject or topic." : "Tick a block, module, subject or topic."}</span></>}</p>
        <SubmitButton className="btn" busy="Creating your quiz…" waiting={pending}>Create quiz<Icon name="arrow" size={17} /></SubmitButton></div>
      <Gate open={!!reply.gate && reply !== seen} onClose={() => setSeen(reply)} title="Quiz Builder is for paid students">Choose the Monthly or Yearly plan to start this quiz.</Gate>
    </form>);
}

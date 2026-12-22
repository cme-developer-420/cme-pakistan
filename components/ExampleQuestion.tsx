"use client";

import { useState } from "react";
import { Icon } from "./Icon";

/** One worked example, written only from the heart failure passage of docs/AI-TEST-PACK.md. Not a bank question: nothing is graded or recorded. */
const STEM = "Which finding points to right ventricular failure rather than left?";
const OPTIONS = [
  ["Breathlessness", "In left ventricular failure blood backs up into the lungs, and that causes breathlessness."],
  ["Orthopnoea", "This also comes from blood backing up into the lungs, so it belongs to left ventricular failure."],
  ["Raised JVP", "In right ventricular failure blood backs up into the body. That raises the JVP and causes ankle oedema."],
  ["Raised BNP", "BNP is released from stretched ventricles and rises in heart failure, so it does not tell the two sides apart."],
] as const;
const RIGHT = 2;

export function ExampleQuestion() {
  const [pick, setPick] = useState<number | null>(null);
  const done = pick !== null;
  return (
    <section className="example" aria-label="Example question">
      <div className="example-head"><b>Example question</b>{done ? <button type="button" className="link-btn" onClick={() => setPick(null)}>Try again</button> : <span>Choose an answer</span>}</div>
      <div className="example-body">
        <p className="q-stem">{STEM}</p>
        <div className="opts">
          {OPTIONS.map(([text, why], i) => (
            <div key={text}>
              <button type="button" className={`opt${done && i === RIGHT ? " correct" : pick === i ? " wrong" : ""}`} disabled={done} onClick={() => setPick(i)}><b>{"ABCD"[i]}</b><span>{text}</span>{done && i === RIGHT && <Icon name="check" size={18} />}</button>
              {done && <p className="why"><b>{i === RIGHT ? "Correct. " : pick === i ? "Your answer. " : ""}</b>{why}</p>}
            </div>))}
        </div>
      </div>
    </section>
  );
}

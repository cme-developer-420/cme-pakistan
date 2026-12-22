"use client";

import Link from "next/link";
import { useState } from "react";

const MODES = [["Tutor", "explained after each answer"], ["Practice", "explained at the end"]] as const;

/** Quiz Builder to try out: every choice works, nothing is sent. The real form is the paid page. */
export function QuizDemo({ modules, subjects, paid }: { modules: string[]; subjects: string[]; paid: boolean }) {
  const [m, setM] = useState<string[]>(modules.slice(0, 2)), [s, setS] = useState<string[]>(subjects.slice(0, 2)), [n, setN] = useState(20), [mode, setMode] = useState(0);
  const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const pick = (label: string, all: string[], on: string[], set: (v: string[]) => void) => (
    <div role="group" aria-label={label}><b>{label}</b><div className="chips">{all.map((x) => <button key={x} type="button" className="chip" aria-pressed={on.includes(x)} onClick={() => set(flip(on, x))}>{x}</button>)}</div></div>);
  const words = (a: string[], none: string) => (a.length === 0 ? none : a.length < 2 ? a[0] : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
  return (
    <div className="demo">
      <div className="demo-form" style={{ marginTop: 0 }}>
        {pick("Modules", modules, m, setM)}
        {pick("Subjects", subjects, s, setS)}
        <div><b id="demo-n">Number of questions</b><input type="range" min={5} max={100} step={5} value={n} aria-labelledby="demo-n" onChange={(e) => setN(Number(e.target.value))} /></div>
        <div role="group" aria-label="Mode"><b>Mode</b><div className="chips">{MODES.map(([l], i) => <button key={l} type="button" className="chip" aria-pressed={mode === i} onClick={() => setMode(i)}>{l}</button>)}</div></div>
      </div>
      <section className="demo-sum" aria-live="polite" aria-label="Your quiz">
        <b>{n}</b>
        <p>questions from {words(s, "every subject")} in {words(m, "every module")}, {MODES[mode][1]}.</p>
        {paid ? <Link className="btn" href="/browse">See the curriculum</Link> : <Link className="btn" href="/plans">Unlock Quiz Builder</Link>}
      </section>
    </div>
  );
}

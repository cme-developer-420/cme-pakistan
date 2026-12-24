"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import type { QuizConfig } from "./actions";

const SIZES = [10, 20, 30, 50, 100];
const POOLS = [["mix", "All questions"], ["new", "Not tried yet"], ["wrong", "Got wrong before"], ["bookmarked", "Bookmarked"]] as const;

/** Quiz configuration: number, difficulty, mode, which questions, options. `most` is what the chosen topics have: no larger number is offered. */
type Props = { levels: string[]; start: Partial<QuizConfig>; images: boolean; count: number; most: number; setCount: (n: number) => void; mode: string; setMode: (m: "practice" | "tutor") => void };
export function Choices({ levels, start, images, count, most, setCount, mode, setMode }: Props) {
  const [custom, setCustom] = useState(!SIZES.includes(count)), size = Math.min(count, most), over = SIZES.find((n) => n > most);
  const sizes = SIZES.map((n) => (n === over && !SIZES.includes(most) ? { n: most, t: `All ${most}`, off: false } : { n, t: `${n}`, off: n > most })); // the first size out of reach becomes "All 14"
  return (
    <section className="card quiz-choices" aria-label="Quiz configuration">
      <div className="card-head"><Icon name="sliders" size={26} /><h2>Quiz configuration</h2></div>
      <fieldset><legend><Icon name="list" size={19} />Number of MCQs</legend>
        <div className="sizes">{sizes.map(({ n, t, off }, i) => <label key={SIZES[i]} className={off ? "off" : undefined} title={off ? `Your choice has ${most} MCQs` : undefined}><input type="radio" name="size" disabled={off} checked={!custom && size === n} onChange={() => { setCustom(false); setCount(n); }} />{t}</label>)}<label><input type="radio" name="size" checked={custom} onChange={() => { setCustom(true); setCount(size); }} />Custom</label></div>
        {custom ? <label className="custom-n">{`How many, up to ${most}`}<input name="count" type="number" min={1} max={most} required value={count || ""} onChange={(e) => setCount(Math.trunc(Number(e.target.value)))} /></label> : <input type="hidden" name="count" value={size} />}
      </fieldset>
      {levels.length > 0 && <fieldset><legend><Icon name="chart" size={19} />Difficulty level</legend>
        <div className="ticks-row">{levels.map((l) => <label key={l}><input type="checkbox" name="level" value={l} defaultChecked={start.levels?.includes(l)} />{l}</label>)}</div><small>Leave them empty for all levels.</small></fieldset>}
      <fieldset><legend><Icon name="play" size={19} />Mode</legend>
        <div className="mode-cards">{([["practice", "checkfile", "Practice mode", "Like an exam. Answers and explanations at the end."], ["tutor", "cap", "Tutor mode", "Every option explained as you answer, with the notes beside it."]] as const).map(([v, i, t, d]) => (
          <label key={v}><input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} /><Icon name={i} size={26} /><b>{t}</b><small>{d}</small></label>))}</div></fieldset>
      <fieldset><legend><Icon name="help" size={19} />Which questions</legend>
        <div className="ticks-row">{POOLS.map(([v, l]) => <label key={v}><input type="radio" name="pool" value={v} defaultChecked={(start.pool ?? "mix") === v} />{l}</label>)}</div></fieldset>
      <fieldset><legend><Icon name="shuffle" size={19} />Additional options</legend>
        <div className="ticks-col"><label><input type="checkbox" name="random" defaultChecked={start.random !== false} />Randomize questions</label>
          {images && <label><input type="checkbox" name="images" defaultChecked={start.images !== false} />Include image-based MCQs</label>}{!images && <input type="hidden" name="images" value="on" />}</div></fieldset>
    </section>);
}

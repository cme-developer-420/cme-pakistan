"use client";

import { useState } from "react";

export type Point = { label: string; value: number | null; note?: string };

/** One line over time with a readable value at every point (hover, touch or keyboard). Days without data are gaps. */
export function Trend({ points, max = 100, unit = "%", label }: { points: Point[]; max?: number; unit?: string; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 320, H = 120, x = (i: number) => (points.length < 2 ? W / 2 : 8 + (i * (W - 16)) / (points.length - 1)), y = (v: number) => H - 8 - (v / max) * (H - 20);
  const first = points.findIndex((p) => p.value !== null);
  const d = points.map((p, i) => (p.value === null ? "" : `${i > first ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`)).join("");
  const shown = at === null ? null : points[at];
  const move = (e: React.PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - b.left) / b.width) * (points.length - 1))))); };
  return (
    <figure className="trend" aria-label={label}>
      <div className="trend-plot" tabIndex={0} role="group" aria-label={`${label}. Use the arrow keys to read each day.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setAt((a) => Math.max(0, Math.min(points.length - 1, (a ?? -1) + (e.key === "ArrowRight" ? 1 : -1)))); } }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {[0, 0.5, 1].map((g) => <path key={g} className="trend-grid" d={`M0 ${y(max * g)}H${W}`} />)}
          <path className="trend-line" d={d} />
        </svg>
        {points.map((p, i) => p.value !== null && <i key={i} className={i === at ? "on" : ""} style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(p.value) / H) * 100}%` }} />)}
        {first < 0 && <p className="trend-note"><span>The line starts with your first answers</span></p>}
        <span className="trend-max">{`${max}${unit}`}</span>
        {shown && <output style={{ left: `${Math.min(84, Math.max(16, (x(at!) / W) * 100))}%` }}><b>{shown.value === null ? "No answers" : `${shown.value}${unit}`}</b>{`${shown.label}${(shown.note && `, ${shown.note}`) ?? ""}`}</output>}
      </div>
      <figcaption><span>{points[0]?.label}</span><span>{points.at(-1)?.label}</span></figcaption>
      <table className="sr-only"><caption>{label}</caption><tbody>{points.map((p, i) => <tr key={i}><th>{p.label}</th><td>{p.value === null ? "none" : `${p.value}${unit}`}</td></tr>)}</tbody></table>
    </figure>);
}

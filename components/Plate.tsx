/**
 * Line-engraved plates, drawn in code (no image files, no stock photos). Each shows a real, simple structure:
 * nothing here labels anatomy or teaches; real diagrams come with the team's notes.
 * All coordinates are computed, so the same plate always renders the same.
 */
import type { ReactNode } from "react";

const r1 = (n: number) => Math.round(n * 10) / 10;
/** Repeatable scatter: same index, same number between 0 and 1. */
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const smooth = (pts: [number, number][]) => pts.map(([x, y], i) => (i ? `L${r1(x)} ${r1(y)}` : `M${r1(x)} ${r1(y)}`)).join("");

/** Two rows of phospholipids, tails facing each other. */
function Membrane() {
  const mid = (x: number) => 120 + Math.sin(x / 62) * 13;
  return <>
    {range(31).flatMap((i) => {
      const x = 4 + i * 13.2, y = mid(x), channel = i > 17 && i < 21;
      if (channel) return [];
      return [-1, 1].map((s) => <g key={`${i}${s}`}>
        <circle cx={r1(x)} cy={r1(y + s * 38)} r="5.4" />
        <path d={`M${r1(x - 2)} ${r1(y + s * 32)}q${s * 2} ${-s * 13} 0 ${-s * 27}M${r1(x + 2)} ${r1(y + s * 32)}q${-s * 2} ${-s * 13} 0 ${-s * 27}`} opacity=".6" />
      </g>);
    })}
    <path d={`M${r1(4 + 18 * 13.2 - 3)} ${r1(mid(242) - 47)}c-9 26 11 40 1 94h13c-7-54-7-54 0-94zM${r1(4 + 20 * 13.2 + 4)} ${r1(mid(268) - 47)}c9 26-11 40-1 94h-13c7-54 7-54 0-94z`} />
    {range(9).map((i) => <circle key={i} cx={r1(196 + rnd(i) * 118)} cy={r1(i < 6 ? 14 + rnd(i + 30) * 44 : 192 + rnd(i + 9) * 34)} r="2.6" fill="currentColor" stroke="none" opacity=".7" />)}
  </>;
}

/** Red cells seen flat and edge-on, with one neutrophil. */
function BloodFilm() {
  const cells = [[42, 52], [104, 30], [168, 58], [70, 116], [136, 128], [30, 178], [96, 196], [330, 40], [386, 84], [352, 142], [300, 196], [384, 206], [214, 206], [262, 34]];
  return <>
    {cells.map(([x, y], i) => i % 5 === 3
      ? <g key={i} transform={`rotate(${r1(rnd(i) * 80 - 40)} ${x} ${y})`}><path d={`M${x - 24} ${y}c0-11 10-10 24-5s24-6 24 5-10 10-24 5-24 6-24-5z`} /></g>
      : <g key={i}><circle cx={x} cy={y} r="25" /><circle cx={x + 1} cy={y + 1} r="10.5" opacity=".5" /><path d={`M${x - 17} ${y + 11}a21 21 0 0 0 31 3`} opacity=".45" /></g>)}
    <circle cx="238" cy="122" r="41" />
    <path d="M216 112c-5-13 13-19 18-8 2 5-1 9 3 12s9-6 16-3c12 5 7 22-5 21-6-1-8-6-13-4s-2 10-9 13c-11 4-19-9-11-17 4-4 5-7 1-14z" fill="currentColor" fillOpacity=".22" />
    {range(26).map((i) => { const a = rnd(i + 50) * 6.28, d = 22 + rnd(i + 80) * 15; return <circle key={i} cx={r1(238 + Math.cos(a) * d)} cy={r1(122 + Math.sin(a) * d)} r="1.1" fill="currentColor" stroke="none" opacity=".7" />; })}
  </>;
}

/** Sarcomeres: Z lines, thin filaments from them, thick filaments between. */
function Sarcomere() {
  const rows = range(8).map((i) => 22 + i * 28);
  return <>
    {[20, 200, 380].map((x) => <path key={x} d={smooth(range(23).map((i) => [x + (i % 2 ? 4 : -4), 8 + i * 10.2]))} />)}
    {rows.flatMap((y, k) => [20, 200].map((x) => <g key={`${k}${x}`}>
      <path d={`M${x + 4} ${y}h68M${x + 108} ${y}h68`} opacity=".7" />
      <path d={`M${x + 40} ${y + 14}h100`} strokeWidth="4.5" strokeLinecap="round" opacity={k === 7 ? 0 : .8} />
      {k < 7 && range(9).filter((i) => i < 4 || i > 4).map((i) => <path key={i} d={`M${x + 46 + i * 11} ${y + 11}l${i < 4 ? -4 : 4} -6`} opacity=".6" />)}
    </g>))}
  </>;
}

/** A normal rhythm strip on ECG paper: P, QRS, T. */
function Ecg() {
  const beat = (x: number): [number, number][] => [[x, 132], [x + 16, 132], [x + 22, 124], [x + 28, 121], [x + 34, 124], [x + 40, 132], [x + 52, 132], [x + 56, 138], [x + 64, 42], [x + 72, 158], [x + 77, 132], [x + 96, 132], [x + 106, 122], [x + 116, 112], [x + 125, 116], [x + 134, 132]];
  return <>
    <path d={range(41).map((i) => `M${i * 10} 0V240`).join("") + range(25).map((i) => `M0 ${i * 10}H400`).join("")} opacity=".14" strokeWidth=".7" />
      <path d={range(9).map((i) => `M${i * 50} 0V240`).join("") + range(5).map((i) => `M0 ${i * 50 + 20}H400`).join("")} opacity=".26" strokeWidth=".9" />
    <path d={smooth([-128, 24, 176, 328].flatMap(beat))} strokeWidth="2.2" />
  </>;
}

/** Bronchial tree: each airway splits in two, thinner every time. */
function Airways() {
  const out: ReactNode[] = [];
  const grow = (x: number, y: number, a: number, len: number, w: number, d: number, k: number) => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    out.push(<path key={k} d={`M${r1(x)} ${r1(y)}L${r1(x2)} ${r1(y2)}`} strokeWidth={w} opacity={r1(0.45 + w / 12)} />);
    if (d === 0) { range(3).forEach((i) => out.push(<circle key={`${k}-${i}`} cx={r1(x2 + Math.cos(a + i - 1) * 5)} cy={r1(y2 + Math.sin(a + i - 1) * 5)} r="3.2" strokeWidth=".9" opacity=".8" />)); return; }
    const spread = 0.36 + rnd(k) * 0.24;
    grow(x2, y2, a - spread, len * (0.74 + rnd(k + 3) * .1), w * .7, d - 1, k * 2);
    grow(x2, y2, a + spread, len * (0.74 + rnd(k + 5) * .1), w * .7, d - 1, k * 2 + 1);
  };
  grow(200, 52, 2.45, 50, 5, 4, 2); grow(200, 52, 0.7, 50, 5, 4, 3);
  return <><path d="M194-6V50M206-6V50" strokeWidth="1.6" />{range(6).map((i) => <path key={i} d={`M194 ${2 + i * 8}q6 4 12 0`} opacity=".7" />)}{out}</>;
}

/** Nerve impulse over time, with its resting line and threshold. */
function Impulse() {
  return <>
    <path d="M24 10V222H390" opacity=".5" /><path d="M24 168H390" strokeDasharray="3 6" opacity=".5" /><path d="M24 138H390" strokeDasharray="3 6" opacity=".35" />
    <path d="M24 168H112C138 168 142 152 150 138C160 112 164 34 180 34C197 34 200 120 214 172C222 200 240 194 262 180C284 169 300 168 390 168" strokeWidth="2.4" />
    {range(8).map((i) => <path key={i} d={`M${70 + i * 44} 222v-6`} opacity=".5" />)}
  </>;
}

/** A stack of vertebrae in side view, following the curves of the spine. */
function Spine() {
  return <>{range(15).map((i) => {
    const t = i / 14, x = 190 + Math.sin(t * 6.1 + .5) * 24, y = 8 + i * 15.6, w = 22 + t * 16, h = 10.5, a = r1(Math.cos(t * 6.1 + .5) * -13);
    return <g key={i} transform={`rotate(${a} ${r1(x)} ${r1(y)})`}>
      <path d={`M${r1(x - w / 2)} ${r1(y - h / 2)}q${r1(w / 2)} 2.4 ${r1(w)} 0q-2.4 ${h / 2} 0 ${h}q${r1(-w / 2)} -2.4 ${r1(-w)} 0q2.4 ${-h / 2} 0 ${-h}z`} fill="currentColor" fillOpacity=".1" />
      <path d={`M${r1(x + w / 2)} ${r1(y - 2)}q9 -4 15 1q10 4 ${r1(18 + t * 6)} 11q-8 3 -17 -3q-8 -4 -15 -4`} opacity=".75" /></g>;
  })}</>;
}

/** Four fused rings: the steroid skeleton. */
function Rings() {
  const R = 40, hex = (cx: number, cy: number) => range(6).map((i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return [cx + R * Math.cos(a), cy + R * Math.sin(a)] as [number, number]; });
  const w = R * Math.sqrt(3), a: [number, number] = [84, 158], b: [number, number] = [84 + w, 158], c: [number, number] = [84 + w * 1.5, 158 - R * 1.5];
  const cr = hex(...c), p = cr[0], q = cr[5]; // right edge of ring C carries the five-sided ring
  const five: [number, number][] = [p, q, [q[0] + 38, q[1] - 12], [q[0] + 62, (p[1] + q[1]) / 2], [p[0] + 38, p[1] + 12]];
  return <>
    {[hex(...a), hex(...b), cr, five].map((h, i) => <path key={i} d={smooth(h) + "Z"} strokeWidth="2" fill="currentColor" fillOpacity={i % 2 ? .04 : .1} />)}
    {[...hex(...a), ...hex(...b), ...cr, ...five].map(([x, y], i) => <circle key={i} cx={r1(x)} cy={r1(y)} r="3" fill="currentColor" stroke="none" />)}
    <path d={`M${r1(five[2][0])} ${r1(five[2][1])}l14 -34l30 -8`} strokeWidth="2" />
  </>;
}

/** Columnar epithelium on its basement membrane. */
function Epithelium() {
  return <>
    {range(13).map((i) => { const x = 8 + i * 30, top = 48 + rnd(i) * 7; return <g key={i}>
      <path d={`M${x} 178V${r1(top + 6)}q0 -6 6 -6h18q6 0 6 6V178`} />
      <ellipse cx={x + 15} cy={r1(138 + rnd(i + 20) * 14)} rx="7.5" ry="14" fill="currentColor" fillOpacity=".24" /><circle cx={x + 16} cy={r1(136 + rnd(i + 20) * 14)} r="1.8" fill="currentColor" stroke="none" />
      <path d={range(7).map((k) => `M${x + 4 + k * 3.6} ${r1(top)}v-9`).join("")} opacity=".6" /></g>; })}
    <path d="M0 184q100 5 200 0t200 0" strokeWidth="2.6" /><path d="M0 200q60 8 130 2t140 6 130-4M0 218q90-8 180 0t220-2" opacity=".5" />
  </>;
}

/** Cleavage: one cell, two, four, then a morula. */
function Cleavage() {
  const zone = (x: number, r: number) => <circle cx={x} cy="120" r={r} opacity=".5" />;
  return <>
    {zone(56, 44)}<circle cx="56" cy="120" r="37" fill="currentColor" fillOpacity=".08" /><circle cx="56" cy="120" r="10" />
    {zone(152, 44)}<ellipse cx="135" cy="120" rx="18" ry="31" fill="currentColor" fillOpacity=".08" /><ellipse cx="170" cy="120" rx="18" ry="31" fill="currentColor" fillOpacity=".08" />
    {zone(248, 44)}{[[232, 104], [264, 104], [232, 136], [264, 136]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="17" fill="currentColor" fillOpacity=".08" />)}
    {zone(344, 44)}{range(12).map((i) => { const a = i * 2.4, d = Math.sqrt(i) * 8.6; return <circle key={i} cx={r1(344 + Math.cos(a) * d)} cy={r1(120 + Math.sin(a) * d)} r="10.5" fill="currentColor" fillOpacity=".08" />; })}
    <path d="M104 120h3M200 120h3M296 120h3" strokeWidth="3" strokeLinecap="round" />
  </>;
}

/** Bound volumes, for the smaller subjects. */
function Volumes() {
  const v = [[60, 34, 150], [98, 26, 172], [128, 40, 138], [172, 30, 164], [206, 22, 146], [232, 44, 178], [280, 28, 156]];
  return <>{v.map(([x, w, h], i) => <g key={i}><rect x={x} y={206 - h} width={w} height={h} rx="2" fill="currentColor" fillOpacity={i % 3 ? .06 : .16} /><path d={`M${x} ${206 - h + 16}h${w}M${x} ${206 - h + 22}h${w}M${x} ${190}h${w}`} opacity=".6" /></g>)}
    <path d="M330 206l-14-138 25-4 16 142z" fill="currentColor" fillOpacity=".08" /><path d="M30 206H372" strokeWidth="2.4" /></>;
}

const PLATES: Record<string, { draw: () => ReactNode; caption: string }> = {
  Foundation: { draw: Membrane, caption: "Cell membrane with a channel" },
  Blood: { draw: BloodFilm, caption: "Red cells and a neutrophil" },
  MSK: { draw: Sarcomere, caption: "Two sarcomeres, thick and thin filaments" },
  CVS: { draw: Ecg, caption: "ECG strip, normal rhythm" },
  Respiratory: { draw: Airways, caption: "Branching airways" },
  Physiology: { draw: Impulse, caption: "Action potential" }, Anatomy: { draw: Spine, caption: "Vertebral column" },
  Biochemistry: { draw: Rings, caption: "Steroid ring skeleton" }, Histology: { draw: Epithelium, caption: "Columnar epithelium" },
  Embryology: { draw: Cleavage, caption: "Cleavage, one cell to morula" }, Minors: { draw: Volumes, caption: "The smaller subjects" },
};
const plateOf = (title: string) => PLATES[title] ?? PLATES.Minors;

/** The drawing alone, in the text colour of its parent. */
export function Plate({ of, className = "plate" }: { of: string; className?: string }) {
  const { draw: Draw } = plateOf(of);
  return <svg className={className} viewBox="0 0 400 240" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true" focusable="false"><Draw /></svg>;
}

/** Plate with its figure caption: used once per screen, in the navy panel. */
export function PlateFigure({ of }: { of: string }) {
  return <figure className="plate-fig"><Plate of={of} /><figcaption>{plateOf(of).caption}</figcaption></figure>;
}

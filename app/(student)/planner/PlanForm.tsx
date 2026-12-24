"use client";

import { SubmitButton } from "@/components/Form";
import { useState, useTransition } from "react";
import { Gate } from "@/components/Gate";
import { Icon } from "@/components/Icon";
import { FeaturePic } from "@/components/Pic";
import { Month } from "./Month";
import { createPlan } from "@/lib/student/planner-actions";
import { daysBetween, MAX_PLAN_DAYS, spread, type DayType } from "@/lib/student/plan-days";
import { addDays } from "@/lib/time";

type Node = { id: string; title: string; parent?: string };
export type PlanTree = { blocks: Node[]; modules: Node[]; subjects: Node[]; topics: (Node & { weak: boolean })[] };
export type PlanStart = { label: string; topics: string[]; days: number; type: DayType; off: string[] };
const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** What is ticked is coloured; what is only open for a look has an arrow. Plan details, then a look at the days, then the plan itself (the drawn three steps). `topics` come in planning order. */
export function PlanForm({ tree, today, initial }: { tree: PlanTree; today: string; initial: PlanStart }) {
  const [on, setOn] = useState(() => new Set(initial.topics)), [at, setAt] = useState<{ b?: string; m?: string; s?: string }>(() => { const t = tree.topics.find((x) => initial.topics.includes(x.id)), s = tree.subjects.find((x) => x.id === t?.parent), m = tree.modules.find((x) => x.id === s?.parent); return { b: m?.parent, m: m?.id, s: s?.id }; });
  const [days, setDays] = useState(String(initial.days)), [type, setType] = useState<DayType>(initial.type), [off, setOff] = useState(initial.off), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [label, setLabel] = useState(initial.label), [step, setStep] = useState(1), [msg, setMsg] = useState(""), [gate, setGate] = useState(false), [pending, start] = useTransition();
  const n = Math.trunc(Number(days)), okDays = n >= 1 && n <= MAX_PLAN_DAYS, end = okDays ? addDays(today, n - 1) : today;
  const subsOf = (m: string) => tree.subjects.filter((s) => s.parent === m).map((s) => s.id), topicsIn = (subs: string[]) => subs.flatMap((s) => { const t = tree.topics.filter((x) => x.parent === s).map((x) => x.id); return t.length ? t : [s]; }); // a subject without topics is ticked as itself
  const inMod = (m: string) => topicsIn(subsOf(m)), inBlock = (b: string) => tree.modules.filter((m) => m.parent === b).flatMap((m) => inMod(m.id));
  const set = (ids: string[], yes: boolean) => setOn((x) => { const c = new Set(x); ids.forEach((i) => (yes ? c.add(i) : c.delete(i))); return c; });
  const picked = tree.topics.filter((t) => on.has(t.id)), offIn = off.filter((d) => d >= today && d <= end), study = daysBetween(today, end).filter((d) => !offIn.includes(d));
  const plan = okDays ? spread(picked.map((t) => ({ id: t.id, subject: t.parent! })), study, type) : null, subject = (id: string) => tree.subjects.find((s) => s.id === id)?.title ?? "";
  const none = on.size > 0 && !picked.length, why = !on.size ? "Choose at least one topic." : !okDays ? `Choose between 1 and ${MAX_PLAN_DAYS} days.` : !study.length ? "Every day of this plan is marked as unavailable." : picked.length && !plan ? `One subject per day needs at least ${new Set(picked.map((t) => t.parent)).size} study days for these subjects. You have ${study.length}.` : "";
  const addOff = () => { if (!from) return; const last = to && to >= from ? to : from; setOff((x) => [...new Set([...x, ...daysBetween(from, last)])].sort()); setFrom(""); setTo(""); };
  const col = (title: string, hint: string, rows: Node[], cur: string | undefined, ids: (id: string) => string[], open: (id: string) => void) => (
    <div className="plan-col"><h3>{title}</h3>{rows.map((r) => { const t = ids(r.id), c = t.filter((x) => on.has(x)).length; return (
      <div key={r.id} className={c > 0 ? "on" : ""}><input type="checkbox" aria-label={`All of ${r.title}`} disabled={!t.length} checked={c > 0 && c === t.length} ref={(el) => { if (el) el.indeterminate = c > 0 && c < t.length; }} onChange={(e) => { set(t, e.target.checked); open(r.id); }} /><button type="button" onClick={() => open(r.id)} aria-expanded={r.id === cur}>{r.title}<Icon name="chev" size={15} /></button></div>); })}{!rows.length && <p>{hint}</p>}</div>);
  const tops = at.s ? tree.topics.filter((t) => t.parent === at.s) : [], allIn = tops.length > 0 && tops.every((t) => on.has(t.id));

  return (
    <fieldset className="bare" disabled={pending}>
      <ol className="steps" aria-label="Steps">{["Plan details", "Review plan", "Your study plan"].map((t, i) => <li key={t} aria-current={step === i + 1 ? "step" : undefined}><i>{i + 1}</i>{t}</li>)}</ol>
      <div className="split wide-left"><div className="stack">
        {step === 1 ? (<>
          <section className="card" aria-label="What do you want to study?"><header className="card-head"><Icon name="target" size={24} /><div><h2>What do you want to study?</h2><p>Tick a whole block, module or subject, or open it and pick topics.</p></div></header>
            <div className="plan-cols">
              {col("Block", "The blocks could not be loaded.", tree.blocks, at.b, inBlock, (b) => setAt({ b }))}
              {col("Module", "Open a block first.", tree.modules.filter((m) => m.parent === at.b), at.m, inMod, (m) => setAt({ b: at.b, m }))}
              {col("Subject", "Open a module first.", tree.subjects.filter((s) => s.parent === at.m), at.s, (s) => topicsIn([s]), (s) => setAt({ ...at, s }))}
              <div className="plan-col"><h3>Topics{tops.length > 0 && <label><input type="checkbox" checked={allIn} onChange={(e) => set(tops.map((t) => t.id), e.target.checked)} />Select all</label>}</h3>
                {tops.map((t) => <label key={t.id} className={on.has(t.id) ? "on" : ""}><input type="checkbox" checked={on.has(t.id)} onChange={(e) => set([t.id], e.target.checked)} /><span>{t.title}{t.weak && <small>Weak topic, planned first</small>}</span></label>)}{!tops.length && <p>{at.s ? "No topics are published here." : "Open a subject first."}</p>}</div></div></section>
          <div className="split even">
            <section className="card" aria-label="Study duration"><header className="card-head"><Icon name="clock" size={24} /><div><h2>Study duration</h2><p>How many days for this plan?</p></div></header>
              <div className="plan-days"><input type="number" min={1} max={MAX_PLAN_DAYS} value={days} aria-label="Number of days" onChange={(e) => setDays(e.target.value)} /><span>days, or finish by</span><input type="date" aria-label="Finish date" min={today} max={addDays(today, MAX_PLAN_DAYS - 1)} value={okDays ? end : ""} onChange={(e) => { const d = e.target.value; if (d >= today) setDays(String(daysBetween(today, d).length)); }} /></div></section>
            <section className="card" aria-label="Daily plan type"><header className="card-head"><Icon name="layers" size={24} /><div><h2>Daily plan type</h2><p>How should subjects be arranged?</p></div></header>
              <div className="picks">{([["mixed", "Multiple subjects per day", "Subjects take turns."], ["single", "One subject per day", "Each day stays with one subject."]] as const).map(([k, t, d]) => <label key={k} className="pick"><input type="radio" name="type" checked={type === k} onChange={() => setType(k)} /><b>{t}<small>{d}</small></b></label>)}</div></section></div>
          <section className="card" aria-label="Unavailable dates"><header className="card-head"><Icon name="x" size={24} /><div><h2>Unavailable dates</h2><p>Days you cannot study, such as tests, events and breaks.</p></div></header>
            <div className="plan-off">{offIn.map((d) => <span key={d} className="tag">{nice(d)}<button type="button" aria-label={`Remove ${nice(d)}`} onClick={() => setOff(off.filter((x) => x !== d))}><Icon name="x" size={14} /></button></span>)}
              <label>From<input type="date" min={today} max={end} value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>To (optional)<input type="date" min={from || today} max={end} value={to} onChange={(e) => setTo(e.target.value)} /></label><button type="button" className="btn-ghost" disabled={!from} onClick={addOff}><Icon name="plus" size={16} />Add dates</button></div></section>
        </>) : (
          <section className="card" aria-label="Review plan"><header className="card-head"><Icon name="list" size={24} /><div><h2>Review your plan</h2><p>{none ? "No topics are published in your choice." : `${picked.length} ${picked.length === 1 ? "topic" : "topics"} over ${study.length} study ${study.length === 1 ? "day" : "days"}. You can move topics later.`}</p></div></header>
            <label className="plan-name">Name of the plan<input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} /></label>
            <ol className="plan-list">{study.map((d) => { const it = plan?.filter((i) => i.day === d) ?? []; return <li key={d}><b>{nice(d)}</b><span>{it.length ? it.map((i) => { const t = tree.topics.find((x) => x.id === i.topic_id)!; return <span key={i.topic_id}>{t.title}<small>{subject(t.parent!)}</small></span>; }) : <small>Free day, for catching up</small>}</span></li>; })}</ol></section>)}
      </div>
      <aside className="stack">
        <section className="card" aria-label="What you get"><div className="card-pic"><FeaturePic name="planner" sizes="(max-width: 1100px) 90vw, 360px" /></div><h2>What you get</h2><ul className="ticks">{["Topics spread over your study days", "Your weak topics come first", "Move a topic or skip a day later", "Topics tick off as you finish them"].map((t) => <li key={t}><Icon name="check" size={16} />{t}</li>)}</ul></section>
        <section className="card" aria-label="Calendar overview"><header className="card-head"><Icon name="calendar" size={24} /><h2>Calendar overview</h2></header><Month today={today} days={[...new Set(plan?.map((i) => i.day) ?? [])]} off={offIn} /></section>
      </aside></div>
      <div className="do-bar" role="group" aria-label="Plan summary"><Icon name={why ? "target" : "check"} size={22} />
        <p aria-live="polite">{msg ? <span className="error" role="alert">{msg}</span> : why || <><b>{none ? "No topics are published in your choice" : `${picked.length} ${picked.length === 1 ? "topic" : "topics"} over ${n} ${n === 1 ? "day" : "days"}`}</b><span>{`${type === "mixed" ? "Several subjects a day" : "One subject a day"}${offIn.length ? `, ${offIn.length} ${offIn.length === 1 ? "day" : "days"} off` : ""}`}</span></>}</p>
        {step === 1 ? <button type="button" className="btn" disabled={!!why} onClick={() => { setStep(2); window.scrollTo(0, 0); }}>Review plan<Icon name="arrow" size={17} /></button>
          : <><button type="button" className="btn-ghost" onClick={() => setStep(1)}>Change the details</button><SubmitButton type="button" className="btn" busy="Creating your plan…" disabled={!!why} waiting={pending} onClick={() => start(async () => { setMsg(""); const r = await createPlan({ label, topics: picked.map((t) => t.id), days: n, type, off: offIn }); if (r?.gate) setGate(true); else if (r?.error) setMsg(r.error); })}><Icon name="calendar" size={18} />Create study plan</SubmitButton></>}</div>
      <Gate open={gate} onClose={() => setGate(false)} title="The study planner is part of the Yearly plan" go="See the Yearly plan">Your plan is ready but not saved. With Yearly you can save it and follow it day by day.</Gate>
    </fieldset>);
}

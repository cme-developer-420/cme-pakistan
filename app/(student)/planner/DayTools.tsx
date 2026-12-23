"use client";

import { SubmitButton } from "@/components/Form";
import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { placeTopic, regeneratePlan, skipDay } from "@/lib/student/planner-actions";

type T = { id: string; title: string };

/** Regenerate: what is not done is spread again over the days that are left. */
export function Regenerate({ label = "Regenerate", main = false }: { label?: string; main?: boolean }) {
  const [msg, setMsg] = useState(""), [pending, start] = useTransition();
  return <span className="regen"><SubmitButton type="button" className={main ? "btn-navy" : "btn-ghost"} busy="Working…" waiting={pending} onClick={() => start(async () => setMsg((await regeneratePlan()).error ?? ""))}><Icon name="refresh" size={17} />{label}</SubmitButton>{msg && <span className="error" role="alert">{msg}</span>}</span>;
}

/** Quick actions, drawn at the foot of the right column: add a topic, move a topic, skip a day. */
export function DayTools({ inPlan, others, today, end, off }: { inPlan: T[]; others: T[]; today: string; end: string; off: string[] }) {
  const [open, setOpen] = useState<"add" | "move" | "skip" | null>(null), [msg, setMsg] = useState<[string, boolean] | null>(null), [pending, start] = useTransition();
  const send = (fd: FormData) => start(async () => {
    const day = String(fd.get("day")), r = open === "skip" ? await skipDay(day) : await placeTopic(String(fd.get("topic")), day);
    setMsg(r.error ? [r.error, true] : [open === "skip" ? "The day is off. Its topics moved to the days that are left." : open === "move" ? "The topic was moved." : "The topic was added.", false]); if (!r.error) setOpen(null);
  });
  const list = open === "add" ? others : inPlan;
  return (
    <><div className="trio-btns">{([["add", "plus", "Add topic"], ["move", "refresh", "Move topic"], ["skip", "skip", "Skip day"]] as const).map(([k, i, t]) => <button key={k} type="button" aria-expanded={open === k} onClick={() => { setMsg(null); setOpen(open === k ? null : k); }}><Icon name={i} size={20} />{t}</button>)}</div>
      {open && (open !== "skip" && !list.length ? <p className="none">{open === "add" ? "Every topic is already in your plan." : "Every topic in your plan is done."}</p> :
        <form action={send} className="day-form">{open !== "skip" && <label>Topic<select name="topic" required>{list.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
          <label>{open === "skip" ? "Day you cannot study" : "To this day"}<input type="date" name="day" min={today} max={end} defaultValue={off.includes(today) ? undefined : today} required /></label><SubmitButton className="btn-navy" busy="Saving…" waiting={pending}>{open === "skip" ? "Skip this day" : open === "move" ? "Move" : "Add"}</SubmitButton></form>)}
      {msg && <p className={msg[1] ? "error" : "status-ok"} role={msg[1] ? "alert" : "status"}>{msg[0]}</p>}</>);
}

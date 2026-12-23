"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { addDays } from "@/lib/time";

const HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Small month: the days that get topics (none before topics are chosen), unavailable days, today. */
export function Month({ today, days: planned, off }: { today: string; days: string[]; off: string[] }) {
  const [m, setM] = useState(today.slice(0, 7)), first = `${m}-01`, lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7, start = addDays(first, -lead);
  const move = (by: number) => setM(addDays(by < 0 ? addDays(first, -1) : addDays(first, 32), 0).slice(0, 7));
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((_, i, all) => i < 35 || all[35].startsWith(m));
  return (
    <div className="month"><header><button type="button" className="icon-btn" aria-label="Month before" onClick={() => move(-1)}><Icon name="back" size={16} /></button><b>{new Date(`${first}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</b><button type="button" className="icon-btn" aria-label="Month after" onClick={() => move(1)}><Icon name="chev" size={16} /></button></header>
      <div className="month-grid">{HEAD.map((h) => <small key={h}>{h}</small>)}{days.map((d) => { const s = off.includes(d) ? "off" : planned.includes(d) ? "in" : ""; return <span key={d} className={`${s}${d === today ? " today" : ""}${d.startsWith(m) ? "" : " out"}`} aria-label={`${Number(d.slice(8))}${s === "off" ? ", unavailable" : s ? ", study day" : ""}`}>{Number(d.slice(8))}</span>; })}</div>
      <ul className="month-key"><li><i className="in" />Study day</li><li><i className="off" />Unavailable</li><li><i className="today" />Today</li></ul></div>);
}

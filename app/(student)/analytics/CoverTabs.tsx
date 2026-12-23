"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { TreeButtons } from "./TreeButtons";

const TABS = [["", "All"], ["subjects", "Subjects"], ["topics", "Topics"]] as const;

/** Detailed syllabus coverage in three views of the same numbers. All three are on the page, so switching is instant. */
export function CoverTabs({ title, start, panels }: { title: string; start: string; panels: [ReactNode, ReactNode, ReactNode] }) {
  const [on, setOn] = useState(start), at = Math.max(0, TABS.findIndex(([k]) => k === on));
  const go = (k: string) => { setOn(k); const u = new URL(location.href); if (k) u.searchParams.set("show", k); else u.searchParams.delete("show"); window.history.replaceState(null, "", u); };
  return (
    <section className="card cov" aria-label={title}>
      <div className="card-head"><Icon name="list" size={24} /><h2 className="grow">{title}</h2>
        <div className="seg small" role="group" aria-label="Show">{TABS.map(([k, l], i) => <button key={k} type="button" aria-pressed={i === at} onClick={() => go(k)}>{l}</button>)}</div>
        {at < 2 && <TreeButtons />}</div>
      {panels.map((p, i) => <div key={i} hidden={i !== at}>{p}</div>)}
    </section>);
}

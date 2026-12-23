"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { LockedLink, Thumb } from "@/components/ui";

type Card = { id: string; topic: string; title: string; meta: string; href: string | null; other: { label: string; href: string | null } | null };

/** The notes of one subject: filter as you type, order, grid or list. */
export function TopicShelf({ cards, pic }: { cards: Card[]; pic: string }) {
  const [q, setQ] = useState(""), [az, setAz] = useState(false), [grid, setGrid] = useState(true);
  const hits = cards.filter((c) => `${c.topic} ${c.title}`.toLowerCase().includes(q.trim().toLowerCase()));
  const shown = az ? [...hits].sort((a, b) => a.topic.localeCompare(b.topic)) : hits;
  return (
    <>
      <div className="tools">
        <label className="search"><Icon name="search" size={18} /><span className="sr-only">Search the topics of this subject</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search topics" /></label>
        <label className="pick-order"><span className="sr-only">Order</span><select value={az ? "az" : "course"} onChange={(e) => setAz(e.target.value === "az")}><option value="course">Course order</option><option value="az">A to Z</option></select></label>
        <div className="seg" role="group" aria-label="Layout"><button type="button" aria-pressed={grid} aria-label="Grid" onClick={() => setGrid(true)}><Icon name="dashboard" size={18} /></button><button type="button" aria-pressed={!grid} aria-label="List" onClick={() => setGrid(false)}><Icon name="list" size={18} /></button></div>
      </div>
      {shown.length === 0 && <p className="none boxed" role="status">{`No topic matches “${q}”.`}</p>}
      <div className={grid ? "shelf" : "shelf as-list"}>{shown.map((c) => (
        <div key={c.id} className="shelf-card"><Thumb of={pic} />
          <span className="grow">{c.href ? <Link className="cover" href={c.href}><b>{c.topic}</b></Link> : <b className="muted">{c.topic}</b>}<small>{`${c.title}${c.meta && `, ${c.meta}`}`}</small>
            {c.other && (c.other.href ? <Link className="twin over" href={c.other.href}><Icon name="file" size={14} />{c.other.label}</Link> : <span className="twin"><Icon name="lock" size={13} />{c.other.label}</span>)}</span>
          {c.href ? <Icon name="chev" size={18} /> : <LockedLink />}</div>))}</div>
    </>);
}

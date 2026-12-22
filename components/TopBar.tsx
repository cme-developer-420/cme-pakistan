"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { logout } from "@/app/(auth)/actions";
import type { Reminder } from "@/lib/student/reminders";
import { AiMark } from "./AiMark";
import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";
import type { IconName } from "./ui";

/** Button with a small menu under it. Closes on Escape, outside click and navigation. */
function Menu({ label, face, className, children }: { label: string; face: ReactNode; className: string; children: ReactNode }) {
  const path = usePathname(), [at, setAt] = useState<string | null>(null), box = useRef<HTMLDivElement>(null);
  const open = at === path;
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setAt(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setAt(null); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button type="button" className={className} aria-label={label} aria-expanded={open} onClick={() => setAt(open ? null : path)}>{face}</button>
      <AnimatePresence>{open && <m.div className="menu-list" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} onClick={(e) => { if ((e.target as Element).closest("[data-close]")) setAt(null); }}>{children}</m.div>}</AnimatePresence>
    </div>);
}

const QUICK: [string, IconName, string][] = [["/tutor", "play", "Continue in Tutor mode"], ["/quiz-builder", "sliders", "Create a quiz"], ["/mocks", "timer", "Take a mock exam"], ["/flashcards/study", "cards", "Study due cards"], ["/planner", "calendar", "Open my study plan"]];

export function TopBar({ name, plan, reminders, ai, aiLocked }: { name: string; plan: string; reminders: Reminder[]; ai: boolean; aiLocked: boolean }) {
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); search.current?.focus(); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  return (
    <header className="topbar">
      <form className="search" role="search" action="/search">
        <Icon name="search" size={18} />
        <label className="sr-only" htmlFor="top-q">Search topics, notes and subjects</label>
        <input ref={search} id="top-q" name="q" type="search" placeholder="Search topics, notes, subjects" autoComplete="off" />
        <kbd>Ctrl K</kbd>
      </form>
      <Menu label="Quick actions" className="quick-btn" face={<><Icon name="plus" size={17} />Quick actions<Icon name="down" size={15} /></>}>
        {QUICK.map(([href, i, t]) => <Link key={href} href={href}><Icon name={i} size={18} />{t}</Link>)}
        {ai && <button type="button" data-close onClick={() => openTutor()}><Icon name="bot" size={18} />Ask the AI Tutor</button>}
      </Menu>
      {ai && <button type="button" className="robot" aria-label={aiLocked ? "AI Tutor, part of the paid plans" : "Open AI Tutor"} title="AI Tutor" onClick={() => openTutor()}><AiMark size={24} />{aiLocked && <span className="lock-badge"><Icon name="lock" size={10} /></span>}</button>}
      <Menu label={reminders.length ? `Reminders, ${reminders.length}` : "Reminders"} className="bell" face={<><Icon name="bell" size={21} />{reminders.length > 0 && <i />}</>}>
        {reminders.length === 0 && <p>No reminders.</p>}
        {reminders.map((r) => <Link key={r.text} href={r.href}><Icon name={r.icon} size={18} /><span>{r.text}{r.when && <small>{r.when}</small>}</span></Link>)}
      </Menu>
      <Menu label="Your account" className="me" face={<><span className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "?"}</span><span className="me-name">{name}</span><Icon name="down" size={15} /></>}>
        <p><b>{name}</b><small>{plan}</small></p>
        <Link href="/plans"><Icon name="crown" size={18} />Plan and payment</Link>
        <Link href="/settings"><Icon name="gear" size={18} />Settings</Link>
        <Link href="/contact"><Icon name="phone" size={18} />Talk to a real person</Link>
        <form action={logout}><button><Icon name="logout" size={18} />Log out</button></form>
      </Menu>
    </header>);
}

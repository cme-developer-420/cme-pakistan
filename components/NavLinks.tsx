"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { AiMark } from "./AiMark";
import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";

type Item = { href: string; label: string; icon: Parameters<typeof Icon>[0]["name"]; tutor?: true };

const mainNav: Item[] = [
  { href: "/", label: "Dashboard", icon: "home" },
  { href: "/browse", label: "Curriculum", icon: "layers" },
  { href: "/qbank", label: "MCQ Bank", icon: "checkfile" },
  { href: "/tutor", label: "Tutor Mode", icon: "play" }, // continues the last open Tutor session, else opens the bank
  { href: "/quiz-builder", label: "Quiz Builder", icon: "target" },
  { href: "/notes", label: "CME Notes", icon: "file" },
  { href: "/notes?kind=textbook", label: "Textbook notes", icon: "book" },
  { href: "/flashcards", label: "Flashcards", icon: "cards" },
  { href: "/mocks", label: "Mock Exams", icon: "timer" },
  { href: "/ospe", label: "OSPE / Viva", icon: "stethoscope" },
  { href: "#ai", label: "AI Tutor", icon: "bot", tutor: true }, // opens the one panel; on Free the panel is locked
];

const workNav: Item[] = [
  { href: "/bookmarks", label: "Saved Work", icon: "bookmark" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/planner", label: "Planner", icon: "calendar" },
  { href: "/settings", label: "Settings", icon: "gear" },
  { href: "/contact", label: "Help & Support", icon: "help" },
];

const mobileNav: Item[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/qbank", label: "MCQs", icon: "checkfile" },
  { href: "/notes", label: "Notes", icon: "file" },
];
const moreNav: Item[] = [...mainNav.filter((i) => !i.tutor && !["/", "/qbank", "/notes"].includes(i.href)), ...workNav, { href: "/plans", label: "Plans", icon: "crown" }];

/** Marks a nav link the moment it is clicked, until the new page is ready. Must sit inside a <Link>. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span className="link-pending" data-pending={pending || undefined} aria-hidden="true" />;
}

/** `ai={false}`: no AI entry while a Practice or Mock session is open. */
export function NavLinks({ list, size = 19, ai = true, aiLocked = true }: { list: "main" | "work" | "more"; size?: number; ai?: boolean; aiLocked?: boolean }) {
  const items = { main: mainNav, work: workNav, more: moreNav }[list].filter((i) => ai || !i.tutor);
  const path = usePathname(), textbook = useSearchParams().get("kind") === "textbook";
  const on = (href: string) => {
    if (href === "/") return path === "/";
    if (href.startsWith("/notes")) return path.startsWith("/notes") && textbook === href.includes("?");
    return path.startsWith(href) || (href === "/browse" && path.startsWith("/topic"));
  };
  return items.map((i) => i.tutor
    ? <button key={i.label} type="button" className="nav-link" onClick={() => openTutor()}><Icon name={i.icon} size={size} /><span>{i.label}</span>{aiLocked && <Icon name="lock" size={14} />}</button>
    : <Link key={i.href} href={i.href} className="nav-link" prefetch={i.href === "/tutor" ? false : undefined} aria-current={on(i.href) ? "page" : undefined}><Icon name={i.icon} size={size} /><span>{i.label}</span><LinkPending /></Link>);
}

/** Every new screen starts at its top; Back and Forward keep the place the browser remembers. */
export function ScrollReset() {
  const path = `${usePathname()}?${useSearchParams()}`, last = useRef(path), back = useRef(false);
  useEffect(() => {
    const pop = () => { back.current = true; };
    window.addEventListener("popstate", pop); return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (last.current !== path && !back.current && !window.location.hash) window.scrollTo(0, 0);
    last.current = path; back.current = false;
  }, [path]);
  return null;
}

/** Phone bar: Home, MCQs, the docked doctor, Notes, More (every other section). */
export function BottomNav({ aiLocked, ai }: { aiLocked: boolean; ai: boolean }) {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const link = (i: Item) => (
    <Link key={i.href} href={i.href} aria-current={on(i.href) ? "page" : undefined}>
      <Icon name={i.icon} />
      <span>{i.label}</span>
      <LinkPending />
    </Link>
  );
  return (
    <nav className="bottom-nav" aria-label="Main">
      {mobileNav.slice(0, 2).map(link)}
      {ai && <button type="button" className="dock" onClick={() => openTutor()} aria-label={aiLocked ? "AI Tutor, part of the paid plans" : "Open AI Tutor"}><AiMark size={26} />{aiLocked && <span className="lock-badge"><Icon name="lock" size={11} /></span>}</button>}
      {link(mobileNav[2])}
      <details key={path} className="more">
        <summary aria-current={moreNav.some((i) => on(i.href)) ? "page" : undefined}><Icon name="more" /><span>More</span></summary>
        <div className="more-sheet"><NavLinks list="more" /></div>
      </details>
    </nav>
  );
}

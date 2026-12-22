"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";

type Item = { href: string; label: string; icon: Parameters<typeof Icon>[0]["name"]; tutor?: true };

export const mainNav: Item[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/browse", label: "Curriculum", icon: "layers" },
  { href: "/qbank", label: "MCQ Bank", icon: "list" },
  { href: "/notes", label: "Notes", icon: "book" },
  { href: "/quiz-builder", label: "Quiz Builder", icon: "sliders" },
  { href: "/mocks", label: "Mock Exams", icon: "timer" },
  { href: "/ai-tutor", label: "AI Tutor", icon: "bot", tutor: true }, // opens the AI Tutor panel; Free sees what it does
];

export const libraryNav: Item[] = [
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/bookmarks", label: "Bookmarks", icon: "bookmark" },
];

export const accountNav: Item[] = [
  { href: "/plans", label: "Plans", icon: "crown" },
  { href: "/contact", label: "Talk to a real person", icon: "phone" },
  { href: "/settings", label: "Settings", icon: "gear" },
];

const mobileNav: Item[] = [
  { href: "/", label: "Home", icon: "dashboard" },
  { href: "/qbank", label: "MCQs", icon: "list" },
  { href: "/notes", label: "Notes", icon: "book" },
];
const moreNav: Item[] = [...mainNav.filter((i) => ["/browse", "/quiz-builder", "/mocks"].includes(i.href)), ...libraryNav, ...accountNav];

/** Marks a nav link the moment it is clicked, until the new page is ready. Must sit inside a <Link>. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span className="link-pending" data-pending={pending || undefined} aria-hidden="true" />;
}

export function NavLinks({ items, size = 19, aiLocked = true }: { items: Item[]; size?: number; aiLocked?: boolean }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        if (i.tutor && !aiLocked) return (
          <button key={i.label} type="button" className="nav-link" onClick={() => openTutor()}>
            <Icon name={i.icon} size={size} /><span>{i.label}</span>
          </button>
        );
        if (i.tutor) return (
          <Link key={i.label} href={i.href} className="nav-link" title="AI Tutor is part of the paid plans" aria-current={path === i.href ? "page" : undefined}>
            <Icon name={i.icon} size={size} /><span>{i.label}</span><Icon name="lock" size={14} /><LinkPending />
          </Link>
        );
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href) || (i.href === "/browse" && path.startsWith("/topic"));
        return (
          <Link
            key={i.href}
            href={i.href}
            className="nav-link"
            aria-current={active ? "page" : undefined}
          >
            <Icon name={i.icon} size={size} />
            <span>{i.label}</span>
            <LinkPending />
          </Link>
        );
      })}
    </>
  );
}

/** Every new screen starts at its top; Back and Forward keep the place the browser remembers. */
export function ScrollReset() {
  const path = usePathname(), last = useRef(path), back = useRef(false);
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

/** Phone bar: Home, MCQs, the docked doctor (Robot sits in the empty middle slot), Notes, More (every other section). */
export function BottomNav() {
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
      <span className="robot-slot" aria-hidden="true" />
      {link(mobileNav[2])}
      <details key={path} className="more">
        <summary aria-current={moreNav.some((i) => on(i.href)) ? "page" : undefined}><Icon name="more" /><span>More</span></summary>
        <div className="more-sheet"><NavLinks items={moreNav} /></div>
      </details>
    </nav>
  );
}

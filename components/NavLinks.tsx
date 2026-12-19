"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

type Item = { href: string; label: string; icon: Parameters<typeof Icon>[0]["name"] };

export const mainNav: Item[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/qbank", label: "MCQ Bank", icon: "list" },
  { href: "/mocks", label: "Mock Exams", icon: "timer" },
  { href: "/quiz-builder", label: "Quiz Builder", icon: "sliders" },
  { href: "/notes", label: "Notes", icon: "book" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/tutor", label: "AI Tutor", icon: "bot" },
  { href: "/plans", label: "Plans", icon: "crown" },
];

export const libraryNav: Item[] = [
  { href: "/search", label: "Search", icon: "search" },
  { href: "/bookmarks", label: "Bookmarks", icon: "bookmark" },
  { href: "/contact", label: "Talk to a real person", icon: "phone" },
  { href: "/settings", label: "Settings", icon: "gear" },
];

export const mobileNav: Item[] = [
  { href: "/", label: "Home", icon: "dashboard" },
  { href: "/qbank", label: "MCQs", icon: "list" },
  { href: "/notes", label: "Notes", icon: "book" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/settings", label: "More", icon: "more" },
];

/** Marks a nav link the moment it is clicked, until the new page is ready. Must sit inside a <Link>. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span className="link-pending" data-pending={pending || undefined} aria-hidden="true" />;
}

export function NavLinks({ items, size }: { items: Item[]; size?: number }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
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

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Main">
      {mobileNav.map((i) => {
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}>
            <Icon name={i.icon} />
            <span>{i.label}</span>
            <LinkPending />
          </Link>
        );
      })}
    </nav>
  );
}

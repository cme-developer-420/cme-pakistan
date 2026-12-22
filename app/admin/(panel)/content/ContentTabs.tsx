"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/admin/content", "Structure & topics"], ["/admin/content/mcqs", "MCQs"], ["/admin/content/notes", "Lecture & revision notes"],
  ["/admin/content/chapters", "Textbook chapters"], ["/admin/content/mocks", "Mock exams"], ["/admin/content/flashcards", "Flashcards"],
  ["/admin/content/preview", "Free preview"], ["/admin/content/removed", "Removed"],
] as const;

export function ContentTabs() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Content sections">
      {TABS.map(([href, label]) => {
        const active = href === "/admin/content" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}>{label}</Link>;
      })}
    </nav>
  );
}

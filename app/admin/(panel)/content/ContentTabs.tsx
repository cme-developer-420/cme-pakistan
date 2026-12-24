"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "@/components/Tabs";

const TABS = [
  ["/admin/content", "Structure & topics", "layers"], ["/admin/content/mcqs", "MCQs", "checkfile"], ["/admin/content/notes", "Notes", "file"],
  ["/admin/content/mocks", "Mock exams", "timer"], ["/admin/content/flashcards", "Flashcards", "cards"],
  ["/admin/content/preview", "Free preview", "eye"], ["/admin/content/removed", "Removed", "trash"],
] as const;

export function ContentTabs() {
  const path = usePathname(), at = TABS.slice(1).find(([href]) => path.startsWith(href))?.[0] ?? TABS[0][0];
  return <Tabs label="Content sections" at={at} items={TABS.map(([href, label, icon]) => ({ key: href, label, icon, href }))} />;
}

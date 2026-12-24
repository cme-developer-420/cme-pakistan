"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTarget } from "./NavPulse";

const SHAPE = [[/^\/$/, "home"], [/^\/(browse|qbank|notes|flashcards|mocks|plans)$|^\/browse\//, "cards"], [/^\/(session|mock)\//, "exam"]] as const;

/** Only when a page takes longer than a moment: its outline takes the place of the old one, in the shape of what is coming. Until then the open page stays. */
export function Waiting() {
  const target = useTarget()?.split("?")[0], path = usePathname(), [shown, setShown] = useState<string | null>(null);
  useEffect(() => { if (!target || target === path) return; const t = setTimeout(() => setShown(target), 650); return () => clearTimeout(t); }, [target, path]);
  if (!target || target === path || shown !== target) return null;
  const shape = SHAPE.find(([p]) => p.test(target))?.[1] ?? "split", n = { home: 9, cards: 6, exam: 3, split: 4 }[shape];
  return <div className={`waiting ${shape}`} role="status"><span className="sr-only">Loading…</span><i className="sk sk-title" /><i className="sk sk-line" /><div>{Array.from({ length: n }, (_, i) => <i key={i} className="sk" />)}</div></div>;
}

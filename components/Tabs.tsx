"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { useTarget } from "./NavPulse";
import type { IconName } from "./ui";

export type Tab = { key: string; label: string; icon?: IconName; href?: string; count?: number };

/**
 * The one way to choose a section of a page, on every screen: one row on a pale track, the chosen one on white. It never wraps, a narrow
 * screen slides it sideways. A tab is marked the moment it is pressed. With `onPick` the sections are already on the page.
 */
export function Tabs({ label, items, at, onPick }: { label: string; items: Tab[]; at: string; onPick?: (key: string) => void }) {
  const target = useTarget(), box = useRef<HTMLElement>(null), on = items.find((i) => i.href && i.href === target)?.key ?? at;
  useEffect(() => {
    const el = box.current, cur = el?.querySelector<HTMLElement>("[aria-current], [aria-pressed='true']");
    if (el && cur && el.scrollWidth > el.clientWidth) el.scrollTo({ left: cur.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2, behavior: "smooth" });
  }, [on]);
  const face = (i: Tab) => <>{i.icon && <Icon name={i.icon} size={18} />}{i.label}{i.count !== undefined && <small>{i.count.toLocaleString("en-US")}</small>}</>;
  return (
    <nav className="tabs" data-stay="" aria-label={label} ref={box}>
      {items.map((i) => (i.href ? <Link key={i.key} href={i.href} scroll={false} aria-current={i.key === on ? "page" : undefined}>{face(i)}</Link>
        : <button key={i.key} type="button" aria-pressed={i.key === on} onClick={() => onPick?.(i.key)}>{face(i)}</button>))}
    </nav>);
}

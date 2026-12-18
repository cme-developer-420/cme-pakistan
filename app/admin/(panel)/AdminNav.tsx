"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ items, horizontal }: { items: { href: string; label: string; badge: number }[]; horizontal?: boolean }) {
  const path = usePathname();
  return (
    <div className={horizontal ? "admin-hnav" : undefined}>
      {items.map((i) => {
        const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className="nav-link" aria-current={active ? "page" : undefined}>
            <span>{i.label}</span>
            {i.badge > 0 && <span className="count-badge">{i.badge}</span>}
          </Link>
        );
      })}
    </div>
  );
}

"use client";

import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/Icon";
import { LinkPending } from "@/components/NavLinks";
import { useTarget } from "@/components/NavPulse";

const ICONS: Record<string, Parameters<typeof Icon>[0]["name"]> = { "/admin": "home", "/admin/content": "file", "/admin/check": "checkfile", "/admin/students": "users", "/admin/settings": "gear" };

export function AdminNav({ items, horizontal }: { items: { href: string; label: string; badge: number }[]; horizontal?: boolean }) {
  const now = usePathname(), path = useTarget()?.split("?")[0] ?? now; // marked at the press
  return (
    <div className={horizontal ? "admin-hnav" : undefined}>
      {items.map((i) => {
        const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className="nav-link" aria-current={active ? "page" : undefined}>
            {ICONS[i.href] && <Icon name={ICONS[i.href]} size={20} />}<span>{i.label}</span>
            {i.badge > 0 && <span className="count-badge">{i.badge}</span>}
            <LinkPending />
          </Link>
        );
      })}
    </div>
  );
}

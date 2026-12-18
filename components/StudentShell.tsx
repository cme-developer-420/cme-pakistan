import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { BottomNav, libraryNav, mainNav, NavLinks } from "./NavLinks";
import { Robot } from "./Robot";
import { Wordmark } from "./Wordmark";

type Props = { children: ReactNode; name: string; year: string; planLabel: string; plan: "free" | "monthly" | "yearly" };

export function StudentShell({ children, name, year, planLabel, plan }: Props) {
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Sidebar">
        <Wordmark />
        <nav aria-label="Main">
          <NavLinks items={mainNav} />
          <div className="nav-group">MY LIBRARY</div>
          <NavLinks items={libraryNav} />
        </nav>
        <div className="nav-spacer" />
        <div className="plan-chip">
          <b>{planLabel} plan</b>
          {planLabel === "Free" ? "Free preview only" : "Full access"}
        </div>
        <div className="plan-chip">
          <b>{name}</b>
          {year} MBBS
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="search" role="search">
            <Icon name="search" size={18} />
            <span>Search topics</span>
          </div>
        </header>
        <header className="mobile-header">
          <Wordmark />
          <Icon name="search" />
        </header>
        <main className="content">{children}</main>
      </div>
      <Robot plan={plan} />
      <BottomNav />
    </div>
  );
}

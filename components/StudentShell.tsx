import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { BottomNav, libraryNav, mainNav, NavLinks } from "./NavLinks";
import { Wordmark } from "./Wordmark";

export function StudentShell({ children }: { children: ReactNode }) {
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
      <BottomNav />
    </div>
  );
}

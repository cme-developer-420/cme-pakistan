import Link from "next/link";
import type { ReactNode } from "react";
import { pktDate } from "@/lib/time";
import { Icon } from "./Icon";
import { accountNav, BottomNav, libraryNav, mainNav, NavLinks } from "./NavLinks";
import { Robot } from "./Robot";
import { Wordmark } from "./Wordmark";

type Props = { children: ReactNode; name: string; year: string; planLabel: string; plan: "free" | "monthly" | "yearly"; endsAt?: string | null };

/** The free-preview message lives in exactly one place per screen: the sidebar card on desktop, the slim strip on phones. */
export function StudentShell({ children, name, year, planLabel, plan, endsAt }: Props) {
  const today = new Date(`${pktDate()}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Sidebar">
        <Link href="/" aria-label="CME Pakistan, dashboard"><Wordmark priority width={116} /></Link>
        <nav aria-label="Main">
          <NavLinks items={mainNav} aiLocked={plan === "free"} />
          <hr />
          <NavLinks items={libraryNav} />
        </nav>
        <div className="nav-spacer" />
        {plan === "free" && (
          <div className="plan-chip">
            <b>Free plan</b>
            <p>A free preview is open. The rest is on Yearly.</p>
            <Link href="/plans" className="btn">See plans</Link>
          </div>
        )}
        <nav aria-label="Account"><NavLinks items={accountNav} /></nav>
        <Link href="/settings" className="side-user">
          <span className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "?"}</span>
          <span><b>{name}</b><small>{year} MBBS{plan !== "free" && `, ${planLabel} plan`}</small></span>
        </Link>
      </aside>
      <div className="main">
        <header className="topbar">
          <form className="search" role="search" action="/search">
            <Icon name="search" size={17} />
            <label className="sr-only" htmlFor="top-q">Search topics, modules and notes</label>
            <input id="top-q" name="q" type="search" placeholder="Search" autoComplete="off" />
          </form>
          <span className="muted small">{today}</span>
        </header>
        <header className="mobile-header">
          <Link href="/" aria-label="CME Pakistan, dashboard"><Wordmark tone="light" width={80} /></Link>
          <Link href="/search" className="icon-btn" aria-label="Search"><Icon name="search" /></Link>
        </header>
        {plan === "free" && <div className="free-banner">Free preview. The rest is on Yearly. <Link href="/plans">See plans</Link></div>}
        {endsAt && <div className="renew-banner" role="status">Your {planLabel} plan ends on <b>{new Date(endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Karachi" })}</b>. Your progress is kept. <Link href={`/plans/pay?plan=${plan}`}>Renew</Link></div>}
        <main className="content">{children}</main>
      </div>
      <Robot plan={plan} />
      <BottomNav />
    </div>
  );
}

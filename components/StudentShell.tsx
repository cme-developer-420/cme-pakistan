import Link from "next/link";
import type { ReactNode } from "react";
import { FREE_PREVIEW, PLAN_CONFIG } from "@/lib/plans";
import { Icon } from "./Icon";
import { BottomNav, libraryNav, mainNav, NavLinks } from "./NavLinks";
import { Robot } from "./Robot";
import { Wordmark } from "./Wordmark";

type Props = { children: ReactNode; name: string; year: string; planLabel: string; plan: "free" | "monthly" | "yearly"; endsAt?: string | null };

export function StudentShell({ children, name, year, planLabel, plan, endsAt }: Props) {
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Sidebar">
        <Wordmark priority />
        <nav aria-label="Main">
          <NavLinks items={mainNav} />
          <div className="nav-group">MY LIBRARY</div>
          <NavLinks items={libraryNav} />
        </nav>
        <div className="nav-spacer" />
        <div className="plan-chip">
          <b><Icon name="crown" size={16} /> {planLabel} plan</b>
          {plan === "free" ? <>Free preview only. <Link href="/plans">See plans</Link></> : `AI doctor: ${PLAN_CONFIG[plan].aiDaily} questions a day.`}
        </div>
        <div className="side-user">
          <span className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "?"}</span>
          <div><b>{name}</b><span>{year} MBBS</span></div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <form className="search" role="search" action="/search">
            <Icon name="search" size={18} />
            <label className="sr-only" htmlFor="top-q">Search topics</label>
            <input id="top-q" name="q" type="search" placeholder="Search topics" autoComplete="off" />
          </form>
        </header>
        <header className="mobile-header">
          <Wordmark tone="light" width={92} />
          <Link href="/search" className="icon-btn" aria-label="Search"><Icon name="search" /></Link>
        </header>
        {plan === "free" && <div className="free-banner"><Icon name="lock" size={15} /> <b>Free preview</b> · {FREE_PREVIEW.mcqs} MCQs + {FREE_PREVIEW.notes} notes <Link href="/plans">Upgrade</Link></div>}
        {endsAt && <div className="renew-banner" role="status"><Icon name="clock" size={15} /> Your {planLabel} plan ends on <b>{new Date(endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Karachi" })}</b>. Progress and bookmarks are always kept. <Link href={`/plans/pay?plan=${plan}`}>Renew</Link></div>}
        <main className="content">{children}</main>
      </div>
      <Robot plan={plan} />
      <BottomNav />
    </div>
  );
}

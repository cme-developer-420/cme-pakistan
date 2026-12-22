import Link from "next/link";
import type { ReactNode } from "react";
import type { Plan } from "@/lib/plans";
import type { Reminder } from "@/lib/student/reminders";
import { ExampleAnswers } from "./Examples";
import { Icon } from "./Icon";
import { MotionRoot } from "./MotionRoot";
import { BottomNav, NavLinks, ScrollReset } from "./NavLinks";
import { TopBar } from "./TopBar";
import { TutorPanel } from "./TutorPanel";
import { Wordmark } from "./Wordmark";

type Props = { children: ReactNode; name: string; planLabel: string; plan: Plan; reminders: Reminder[]; ai?: boolean };

/** The drawn frame: navy sidebar and top bar around one light panel. The free-preview message lives in one place per
 *  screen: the sidebar card on desktop, the slim strip on phones. `ai={false}` during Practice and Mock: no help there. */
export function StudentShell({ children, name, planLabel, plan, reminders, ai = true }: Props) {
  const free = plan === "free", ending = reminders.find((r) => r.icon === "crown");
  return (
    <MotionRoot><div className="shell">
      <ScrollReset />
      <aside className="sidebar" aria-label="Sidebar">
        <Link href="/" aria-label="CME Pakistan, dashboard"><Wordmark priority width={116} /></Link>
        <nav aria-label="Main"><NavLinks list="main" ai={ai} aiLocked={free} /><hr /><NavLinks list="work" /></nav>
        {free && <Link href="/plans" className="plan-chip"><b>Free preview</b><span>The rest is on the paid plans</span></Link>}
      </aside>
      <div className="main">
        <TopBar name={name} plan={`${planLabel} plan`} reminders={reminders} ai={ai} aiLocked={free} />
        <header className="mobile-header">
          <Link href="/" aria-label="CME Pakistan, dashboard"><Wordmark width={80} /></Link>
          <Link href="/search" className="icon-btn" aria-label="Search"><Icon name="search" /></Link>
        </header>
        <div className="sheet">
          {free && <div className="free-banner">Free preview. The rest is on the paid plans. <Link href="/plans">See plans</Link></div>}
          {ending && <div className="renew-banner" role="status">{ending.text}, on <b>{ending.when}</b>. Your progress is kept. <Link href={ending.href}>Renew</Link></div>}
          <main className="content">{children}</main>
        </div>
      </div>
      {ai && <TutorPanel locked={free} example={free ? <ExampleAnswers /> : undefined} />}
      <BottomNav aiLocked={free} ai={ai} />
    </div></MotionRoot>
  );
}

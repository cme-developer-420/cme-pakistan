import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PlanCards } from "@/components/PlanCards";
import type { IconName } from "@/components/ui";
import { Wordmark } from "@/components/Wordmark";

export const metadata: Metadata = { title: "CME Pakistan, Clinicals Made Easy", description: "MCQs, notes, flashcards and mock exams for MBBS students in Pakistan, in one place." };

const FEATURES: [IconName, string, string][] = [["checkfile", "MCQ Bank", "Every option explained"], ["file", "Notes", "Master and revision"], ["cards", "Flashcards", "Spaced repetition"], ["timer", "Mock exams", "Timed, marked at once"], ["calendar", "Planner", "Your topics, day by day"], ["bot", "AI Tutor", "Answers with the source"]];

const PULSE = "h40q9 0 14-10t14 0 10 10h22l7 9 13-74 15 98 10-33h24q10 0 17-14t17 0 12 14h24"; // P wave, QRS, T wave: 239 wide, back on the line
const BEAT = `M0 110h60${PULSE}h800${PULSE}h140`;

/** Public landing page: what a signed-out visitor sees at the site address. Static, no session lookup. */
export default function Welcome() {
  return (
    <div className="landing">
      <section className="land-hero" aria-label="CME Pakistan">
        <svg className="land-beat" viewBox="0 0 1440 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path pathLength={1} d={BEAT} /><path pathLength={1} d={BEAT} /></svg>
        <header className="land-top"><Link href="/welcome" aria-label="CME Pakistan"><Wordmark tone="light" width={120} priority /></Link>
          <nav aria-label="Main"><a href="#features">Features</a><a href="#pricing">Pricing</a></nav>
          <span className="land-go"><Link href="/login" className="btn-ghost">Log in</Link><Link href="/signup" className="btn">Get started</Link></span></header>
        <div><div><p className="land-pill"><Icon name="cap" size={17} />For MBBS students in Pakistan</p>
          <h1>Master medicine.<br />Learn smarter.</h1>
          <p className="land-lead">MCQs, notes, flashcards and mock exams that follow your blocks, modules and topics, all in one place.</p>
          <div className="land-go"><Link href="/signup" className="btn">Start free<Icon name="arrow" size={18} /></Link><a href="#features" className="btn-ghost">Explore features</a></div></div></div>
      </section>
      <ul className="land-strip" id="features">{FEATURES.map(([i, t, d]) => <li key={t}><Icon name={i} size={28} /><b>{t}</b><small>{d}</small></li>)}</ul>
      <main className="land-plans" id="pricing"><h2>Choose your plan</h2><p>Pay securely via Easypaisa or bank transfer. Access is activated upon payment verification.</p><PlanCards /></main>
      <footer className="land-foot"><span>{`© ${new Date().getFullYear()} Clinicals Made Easy`}</span></footer>
    </div>);
}

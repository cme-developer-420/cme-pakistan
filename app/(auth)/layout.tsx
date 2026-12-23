import { Suspense } from "react";
import { Icon } from "@/components/Icon";
import { NavPulse } from "@/components/NavPulse";
import { Wordmark } from "@/components/Wordmark";
import { WarmUp } from "./WarmUp";

const POINTS = [["checkfile", "MCQ Bank", "Every option explained, right and wrong"], ["file", "Notes", "Master Notes and Revision Notes for each topic"], ["timer", "Mock exams", "Timed like the hall, marked at once"], ["bot", "AI Tutor", "Answers from CME material, with the source"]] as const;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <WarmUp /><Suspense><NavPulse /></Suspense>
      <section className="auth-side" aria-label="CME Pakistan">
        <header className="auth-head"><Wordmark tone="light" width={120} priority /><p className="auth-name">Clinicals Made Easy</p></header>
        <div><h2>Your first year, block by block</h2><p>One place for the whole of 1st Year MBBS.</p></div>
        <ul className="auth-points">{POINTS.map(([i, t, d]) => <li key={t}><span className="mini"><Icon name={i} size={22} /></span><span><b>{t}</b><small>{d}</small></span></li>)}</ul>
      </section>
      <div className="auth-main"><main className="auth-card">{children}</main>
        <footer className="auth-foot">{`© ${new Date().getFullYear()} Clinicals Made Easy`}</footer></div>
    </div>
  );
}

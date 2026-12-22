import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { Plate } from "./Plate";

export type IconName = Parameters<typeof Icon>[0]["name"];

export const SUBJECT_STYLE: Record<string, { icon: Parameters<typeof Icon>[0]["name"]; color: string; tint: string }> = {
  Anatomy: { icon: "bone", color: "#a3443b", tint: "#f6e4e1" },
  Physiology: { icon: "pulse", color: "#2f6aa3", tint: "#e1ecf7" },
  Biochemistry: { icon: "flask", color: "#6a4fa0", tint: "#ebe5f6" },
  Histology: { icon: "microscope", color: "#a64a78", tint: "#f6e2ec" },
  Embryology: { icon: "baby", color: "#b9791b", tint: "#f8ecd6" },
  Minors: { icon: "layers", color: "#4b5f86", tint: "#e4e9f2" },
};
export const subjectStyle = (t: string) => SUBJECT_STYLE[t] ?? SUBJECT_STYLE.Minors;

export function Bar({ pct, color }: { pct: number; color?: string }) {
  return <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%`, background: color }} /></div>;
}

/** Locked item: a quiet lock, tap opens Plans. Pass a label only where the lock stands alone. */
export function LockedLink({ label }: { label?: string }) {
  return <Link href="/plans" className={label ? "lock-chip" : "lock-chip bare"} aria-label={`${label ?? "Paid plans"} — locked, see plans`}><Icon name="lock" size={15} />{label && ` ${label}`}</Link>;
}

/** Shown under "Minors" wherever students pick a subject: the word alone means nothing to a new student. */
export const MINORS_HINT = "The smaller subjects of this module, outside the main five";

export function StatePill({ state }: { state: "not_started" | "in_progress" | "done" }) {
  return state === "not_started" ? null : <span className={`status-pill ${state === "done" ? "pill-done" : "pill-prog"}`}>{state === "done" ? "Done" : "In progress"}</span>;
}

/** Empty state: what this place is for, and at most one thing to do now. */
export function Empty({ icon, title, children, href, action }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; children?: ReactNode; href?: string; action?: string }) {
  return (
    <section className="card empty">
      <Icon name={icon} size={26} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {href && <Link className="btn-link" href={href}>{action}</Link>}
    </section>);
}

export const listWords = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

/** Home / MCQ Bank / Block A: the last entry is the page itself. */
export function Crumbs({ items }: { items: [string, string?][] }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link href="/" aria-label="Dashboard"><Icon name="home" size={17} /></Link>
      {items.map(([t, href]) => <span key={t + href}><i aria-hidden="true">/</i>{href ? <Link href={href}>{t}</Link> : <b aria-current="page">{t}</b>}</span>)}
    </nav>);
}

/** The banner every drawn screen opens with: title, one sentence, chips, engraved plate at the right. */
export function Banner({ title, text, chips = [], of, icon, tone = "navy", children }: { title: string; text?: ReactNode; chips?: [IconName, string][]; of?: string; icon?: IconName; tone?: "navy" | "light"; children?: ReactNode }) {
  return (
    <section className={`banner ${tone}`} aria-label={title}>
      {of && <div className="banner-art" aria-hidden="true"><Plate of={of} /></div>}
      {icon && <span className="banner-icon"><Icon name={icon} size={30} /></span>}
      <div className="banner-text">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {chips.length > 0 && <ul className="banner-chips">{chips.map(([i, t]) => <li key={t}><Icon name={i} size={16} />{t}</li>)}</ul>}
        {children}
      </div>
    </section>);
}

/** Progress ring. `parts` are counts drawn in order over the neutral track. */
export function Ring({ parts, total, big, small, size = 132 }: { parts: [number, string][]; total: number; big: ReactNode; small?: string; size?: number }) {
  const C = 2 * Math.PI * 42, sum = parts.map((_, i) => parts.slice(0, i).reduce((a, [n]) => a + n, 0));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" className="ring-track" />
        {total > 0 && parts.map(([n, color], i) => n > 0 && <circle key={i} cx="50" cy="50" r="42" stroke={color} strokeDasharray={`${(n / total) * C} ${C}`} strokeDashoffset={-(sum[i] / total) * C} />)}
      </svg>
      <span><b>{big}</b>{small && <small>{small}</small>}</span>
    </div>);
}

/** Donut legend: what each colour is, with its count. */
export const RingKey = ({ rows }: { rows: [string, ReactNode, string][] }) => <ul className="ring-key">{rows.map(([l, v, c]) => <li key={l}><i style={{ background: c }} /><span>{l}</span><b>{v}</b></li>)}</ul>;

export const Tag = ({ icon, children }: { icon: IconName; children: ReactNode }) => <span className="tag"><Icon name={icon} size={16} />{children}</span>;

/** "12 MCQs" tag; nothing at all when there are none. */
export const Count = ({ icon, n, one }: { icon: IconName; n: number; one: string }) => n > 0 && <Tag icon={icon}>{n.toLocaleString("en-US")} {n === 1 ? one : `${one}s`}</Tag>;

/** Card with a picture header (block, module, subject). `children` sits between the picture and the button. */
export function PicCard({ href, of, title, badge, go, tint, children, current }: { href: string; of: string; title: string; badge?: string; go: string; tint?: string; children?: ReactNode; current?: boolean }) {
  return (
    <article className={`pic-card${current ? " current" : ""}`}>
      <div className="pic" style={tint ? { ["--tint" as string]: tint } : undefined}><Plate of={of} />{badge && <span className="pic-badge">{badge}</span>}<h3>{title}</h3></div>
      <div className="pic-body">{children}<Link className={current ? "btn" : "btn-navy"} href={href}>{go}<span className="sr-only"> {title}</span><Icon name="arrow" size={17} /></Link></div>
    </article>);
}

/** Choice card with a round arrow (Notes, Flashcards, Mock Exams). */
export function DoorCard({ href, of, title, text, tint, spine }: { href: string; of: string; title: string; text?: ReactNode; tint?: string; spine?: string }) {
  return (
    <Link href={href} className="door" style={{ ["--tint" as string]: tint, ["--spine" as string]: spine }}>
      <span className="door-art"><Plate of={of} /></span>
      <span className="door-foot"><span><b>{title}</b>{text && <small>{text}</small>}</span><i><Icon name="arrow" size={18} /></i></span>
    </Link>);
}

/** Row of short true statements under a landing screen. */
export const Strip = ({ items }: { items: [IconName, string, string?][] }) => <ul className="strip">{items.map(([i, t, d]) => <li key={t}><Icon name={i} size={24} /><span><b>{t}</b>{d && <small>{d}</small>}</span></li>)}</ul>;

/** "42% complete", or plain words when nothing is done yet: nobody is shown a 0%. */
export const pctText = (pct: number, word = "complete") => (pct > 0 ? `${pct}% ${word}` : "Not started");

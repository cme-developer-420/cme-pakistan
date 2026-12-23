import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { FeaturePic, shapeOf, TermPic, type Feature } from "./Pic";

export type IconName = Parameters<typeof Icon>[0]["name"];

export const SUBJECT_STYLE: Record<string, { icon: Parameters<typeof Icon>[0]["name"]; color: string; tint: string }> = {
  Anatomy: { icon: "bone", color: "#b23a2f", tint: "#ffe6e2" },
  Physiology: { icon: "pulse", color: "#0b5cd6", tint: "#dcebff" },
  Biochemistry: { icon: "flask", color: "#6b45bd", tint: "#ece4ff" },
  Histology: { icon: "microscope", color: "#b03a86", tint: "#ffe3f4" },
  Embryology: { icon: "baby", color: "#a85a14", tint: "#ffecd8" },
  Minors: { icon: "layers", color: "#0a6f74", tint: "#d9f5f3" },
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

/** The banner every drawn screen opens with: title, one sentence, chips, and at the right its own hero picture or the picture of the block, module or subject it shows. */
export function Banner({ title, text, chips = [], of, hero, icon, tone = "navy", children }: { title: string; text?: ReactNode; chips?: [IconName, string][]; of?: string; hero?: Feature; icon?: IconName; tone?: "navy" | "light"; children?: ReactNode }) {
  return (
    <section className={`banner ${tone}`} aria-label={title}>
      {(hero || of) && <div className={`banner-art${hero ? "" : " term"}`} style={hero && { ["--shape" as string]: shapeOf(hero).shape, maxHeight: shapeOf(hero).tall }}>{hero ? <FeaturePic name={hero} sizes="(max-width: 600px) 100vw, 760px" priority /> : <TermPic of={of!} sizes="(max-width: 900px) 100vw, 480px" priority />}</div>}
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
export const Count = ({ icon, n, one }: { icon: IconName; n: number; one: string }) => n > 0 && <Tag icon={icon}>{`${n.toLocaleString("en-US")} ${n === 1 ? one : `${one}s`}`}</Tag>;

/** Card with a picture header (block, module, subject). `children` sits between the picture and the button. */
export function PicCard({ href, of, title, badge, go, tint, children, current }: { href: string; of: string; title: string; badge?: string; go: string; tint?: string; children?: ReactNode; current?: boolean }) {
  return (
    <article className={`pic-card${current ? " current" : ""}`}>
      <div className="pic" style={tint ? { ["--tint" as string]: tint } : undefined}><TermPic of={of} sizes="(max-width: 900px) 70vw, 360px" />{badge && <span className="pic-badge">{badge}</span>}<h3>{title}</h3></div>
      <div className="pic-body">{children}<Link className={current ? "btn" : "btn-navy"} href={href}>{go}<span className="sr-only">{` ${title}`}</span><Icon name="arrow" size={17} /></Link></div>
    </article>);
}

/** Choice card with a round arrow (Notes, Flashcards, Mock Exams). */
export function DoorCard({ href, of, card, title, text }: { href: string; of?: string; card?: Feature; title: string; text?: ReactNode }) {
  return (
    <Link href={href} className="door">
      <span className={`door-art${card ? " feature" : ""}`}>{card ? <FeaturePic name={card} sizes="(max-width: 900px) 100vw, 400px" /> : <TermPic of={of!} sizes="(max-width: 900px) 100vw, 560px" />}</span>
      <span className="door-foot"><span><b>{title}</b>{text && <small>{text}</small>}</span><i><Icon name="arrow" size={18} /></i></span>
    </Link>);
}

/** Row of short true statements under a landing screen. */
export const Strip = ({ items }: { items: [IconName, string, string?][] }) => <ul className="strip">{items.map(([i, t, d]) => <li key={t}><Icon name={i} size={24} /><span><b>{t}</b>{d && <small>{d}</small>}</span></li>)}</ul>;

/** "42% complete". Zero is a value too. */
export const pctText = (pct: number, word = "complete") => `${pct}% ${word}`;

/** Small landscape picture in front of a row. */
export const Thumb = ({ of }: { of: string }) => <span className="thumb"><TermPic of={of} sizes="112px" /></span>;

/** A card with nothing in it yet: what will stand here, and at most one thing to do. */
export const Blank = ({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) => <div className="blank"><span className="mini big round"><Icon name={icon} size={24} /></span><b>{title}</b>{children && <p>{children}</p>}{action}</div>;

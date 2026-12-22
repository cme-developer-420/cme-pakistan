import Link from "next/link";
import { Icon } from "./Icon";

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
export function Empty({ icon, title, children, href, action }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; children?: React.ReactNode; href?: string; action?: string }) {
  return (
    <section className="card empty">
      <Icon name={icon} size={26} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {href && <Link className="btn-link" href={href}>{action}</Link>}
    </section>);
}

export const listWords = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

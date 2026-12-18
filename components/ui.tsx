import Link from "next/link";
import { Icon } from "./Icon";

export const SUBJECT_STYLE: Record<string, { icon: Parameters<typeof Icon>[0]["name"]; color: string; tint: string }> = {
  Anatomy: { icon: "bone", color: "#a3443b", tint: "#f6e4e1" },
  Physiology: { icon: "pulse", color: "#2f6aa3", tint: "#e1ecf7" },
  Biochemistry: { icon: "flask", color: "#6a4fa0", tint: "#ebe5f6" },
  Histology: { icon: "microscope", color: "#a64a78", tint: "#f6e2ec" },
  Embryology: { icon: "baby", color: "#b9791b", tint: "#f8ecd6" },
  Minors: { icon: "layers", color: "#12857f", tint: "#dcf1ef" },
};
export const subjectStyle = (t: string) => SUBJECT_STYLE[t] ?? SUBJECT_STYLE.Minors;

export function Bar({ pct, color }: { pct: number; color?: string }) {
  return <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%`, background: color }} /></div>;
}

/** Premium surface that is visible but locked: lock icon + plan label; tap opens Plans. */
export function LockedLink({ label = "Premium" }: { label?: string }) {
  return <Link href="/plans" className="lock-chip" aria-label={`${label} — locked, see plans`}><Icon name="lock" size={16} /> {label}</Link>;
}

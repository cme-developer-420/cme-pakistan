import Link from "next/link";
import { Icon } from "./Icon";

/** Doctor-robot illustration (placeholder art, swappable here only). */
export function DoctorRobot({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="22.5" y="3" width="3" height="5" rx="1.5" fill="#13307e" />
      <circle cx="24" cy="3.5" r="2.5" fill="#1fa39b" />
      <rect x="9" y="8" width="30" height="22" rx="9" fill="#e8edfb" stroke="#13307e" strokeWidth="2" />
      <rect x="13" y="13" width="22" height="11" rx="5.5" fill="#0d1f5c" />
      <circle cx="19" cy="18.5" r="2.6" fill="#5fd0c6" />
      <circle cx="29" cy="18.5" r="2.6" fill="#5fd0c6" />
      <path d="M11 45c0-8 5.8-13 13-13s13 5 13 13z" fill="#fff" stroke="#13307e" strokeWidth="2" />
      <path d="M20 32l4 6 4-6" fill="none" stroke="#13307e" strokeWidth="2" strokeLinejoin="round" />
      <path d="M17 34v4a3.5 3.5 0 0 0 7 0" fill="none" stroke="#1fa39b" strokeWidth="2" strokeLinecap="round" />
      <circle cx="31" cy="39" r="2.4" fill="#b4372d" />
      <path d="M30 39h2M31 38v2" stroke="#fff" strokeWidth="1" />
    </svg>
  );
}

/** Floating doctor robot. Locked on Free (tap goes to Plans, zero AI use); opens the AI tutor on paid plans.
 *  Not rendered in Practice/Mock (exam layout has no shell). */
export function Robot({ plan }: { plan: "free" | "monthly" | "yearly" }) {
  const locked = plan === "free";
  return (
    <Link href={locked ? "/plans" : "/tutor"} className="robot" aria-label={locked ? "AI doctor — locked on Free, see plans" : "Ask the CME AI doctor"} title={locked ? "AI doctor is part of the paid plans" : "Ask the CME AI doctor"}>
      <DoctorRobot />
      {locked && <span className="lock-badge"><Icon name="lock" size={13} /></span>}
    </Link>
  );
}

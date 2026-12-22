import Link from "next/link";
import { Icon } from "./Icon";
import { TutorPanel } from "./TutorPanel";
import { DoctorRobot } from "./DoctorRobot";

/** Floating doctor robot. Locked on Free (tap goes to Plans, zero AI use); opens the AI Tutor panel on paid plans.
 *  Not rendered in Practice/Mock (exam layout has no shell). */
export function Robot({ plan }: { plan: "free" | "monthly" | "yearly" }) {
  if (plan !== "free") return <TutorPanel />;
  return (
    <Link href="/plans" className="robot" aria-label="AI Tutor — locked on Free, see plans" title="AI Tutor is part of the paid plans">
      <DoctorRobot />
      <span className="lock-badge"><Icon name="lock" size={11} /></span>
    </Link>
  );
}

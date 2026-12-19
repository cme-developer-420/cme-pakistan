import Link from "next/link";
import { Icon } from "./Icon";
import { RobotChat } from "./RobotChat";
import { DoctorRobot } from "./DoctorRobot";

/** Floating doctor robot. Locked on Free (tap goes to Plans, zero AI use); opens the AI tutor on paid plans.
 *  Not rendered in Practice/Mock (exam layout has no shell). */
export function Robot({ plan }: { plan: "free" | "monthly" | "yearly" }) {
  const locked = plan === "free";
  if (!locked) return <RobotChat />;
  return (
    <Link href={locked ? "/plans" : "/tutor"} className="robot" aria-label={locked ? "AI doctor — locked on Free, see plans" : "Ask the CME AI doctor"} title={locked ? "AI doctor is part of the paid plans" : "Ask the CME AI doctor"}>
      <DoctorRobot />
      {locked && <span className="lock-badge"><Icon name="lock" size={13} /></span>}
    </Link>
  );
}

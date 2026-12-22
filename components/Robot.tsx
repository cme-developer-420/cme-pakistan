import Link from "next/link";
import { Icon } from "./Icon";
import { TutorPanel } from "./TutorPanel";
import { AiMark } from "./AiMark";

/** Floating AI Tutor button. Locked on Free (tap shows what it does, zero AI use); opens the AI Tutor panel on paid plans.
 *  Not rendered in Practice/Mock (exam layout has no shell). */
export function Robot({ plan }: { plan: "free" | "monthly" | "yearly" }) {
  if (plan !== "free") return <TutorPanel />;
  return (
    <Link href="/ai-tutor" className="robot" aria-label="AI Tutor, part of the paid plans" title="AI Tutor is part of the paid plans">
      <AiMark />
      <span className="lock-badge"><Icon name="lock" size={11} /></span>
    </Link>
  );
}

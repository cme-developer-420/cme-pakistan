import Link from "next/link";
import { Icon } from "./Icon";

/** Floating doctor-robot shortcut. Locked on Free (tap goes to Plans); links to the AI tutor on paid plans. */
export function Robot({ plan }: { plan: "free" | "monthly" | "yearly" }) {
  const locked = plan === "free";
  return (
    <Link href={locked ? "/plans" : "/tutor"} className={`robot${locked ? " locked" : ""}`} aria-label={locked ? "AI tutor — locked, see plans" : "Open the AI tutor"}>
      <Icon name={locked ? "lock" : "bot"} size={26} />
    </Link>
  );
}

import Link from "next/link";
import { PLAN_CONFIG, PLAN_POINTS, type Plan } from "@/lib/plans";
import { Icon } from "./Icon";

const LINE: Record<Plan, string> = { free: "For a first look", monthly: "Ends after one month and never renews by itself.", yearly: `Works out at Rs ${Math.round(PLAN_CONFIG.yearly.pricePkr / 12)} a month. Ends after 12 months and never renews by itself.` };

/** Free, Monthly, Yearly. Used on the public page (no `current`) and on Plans. */
export function PlanCards({ current }: { current?: Plan }) {
  return (
    <div className="plans">{(["free", "monthly", "yearly"] as const).map((k) => { const c = PLAN_CONFIG[k], mine = current === k; return (
      <section key={k} className={`plan-card ${k}`} aria-label={`${c.label} plan`}>
        <div className="plan-top"><h3>{c.label}</h3>{mine ? <span className="status-pill pill-done">Your plan</span> : k === "yearly" && <span className="best-tag">Best value</span>}</div>
        <p className="plan-price">{`Rs ${c.pricePkr.toLocaleString("en-US")}`}{k !== "free" && <>{" "}<small>{k === "yearly" ? "a year" : "a month"}</small></>}</p>
        <p className="plan-sub">{LINE[k]}</p>
        <ul className="ticks">{PLAN_POINTS[k].map((f) => <li key={f}><Icon name="check" size={17} />{f}</li>)}</ul>
        {k === "free" ? (current ? null : <Link className="btn-ghost block" href="/signup">Start free</Link>)
          : <Link className={`${k === "yearly" ? "btn" : "btn-navy"} block`} href={current ? `/plans/pay?plan=${k}` : "/signup"}>{`${mine ? "Renew" : "Choose"} ${c.label}`}</Link>}
      </section>); })}</div>);
}

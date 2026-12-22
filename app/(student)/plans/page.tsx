import Link from "next/link";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AI_PITCH, PLAN_CONFIG, type Plan } from "@/lib/plans";
import { pktDay } from "@/lib/time";

const FEATURES: Record<Plan, string[]> = {
  free: ["Free preview of the MCQs and notes", "Syllabus tracker and study streak"],
  monthly: ["Full MCQ bank with every option explained", "All lecture, textbook and revision notes", "Quiz Builder and mock exams", AI_PITCH.monthly],
  yearly: ["Everything in Monthly", AI_PITCH.yearly],
};
const STEPS = [
  { t: "Choose a plan", d: "Pick Monthly or Yearly." },
  { t: "Pay by Easypaisa or bank transfer", d: "Send the amount to the account shown." },
  { t: "Upload screenshot and transaction ID", d: "The team matches it to the receiving account." },
  { t: "Activated after review", d: "Your plan starts when the team confirms the payment." },
] as const;

const STATUS: Record<string, string> = { pending: "Waiting for verification", verified: "Verified", rejected: "Not verified", applied: "Activated", released: "Code released" };

export default async function Plans({ searchParams }: { searchParams: Promise<{ submitted?: string; activated?: string }> }) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  const [{ data: pays }, { data: sub }, { data: promos }] = await Promise.all([
    sb.from("payments").select("id, plan, amount_pkr, method, status, reject_reason, created_at").order("created_at", { ascending: false }).limit(20),
    sb.from("subscriptions").select("plan, ends_at").eq("status", "active").gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("promo_redemptions").select("code, discount_percent, plan, list_price_pkr, amount_pkr, payment_id, status, created_at").order("created_at", { ascending: false }).limit(20), // empty until 0019 runs
  ]);
  const last = pays?.[0];
  const promoOf = new Map((promos ?? []).filter((r) => r.payment_id).map((r) => [r.payment_id, r]));
  const history = [
    ...(pays ?? []).map((p) => ({ at: p.created_at, plan: p.plan as Plan, amount: p.amount_pkr, how: p.method === "bank" ? "Bank transfer" : "Easypaisa", promo: promoOf.get(p.id), status: p.status })),
    ...(promos ?? []).filter((r) => !r.payment_id).map((r) => ({ at: r.created_at, plan: r.plan as Plan, amount: r.amount_pkr, how: "Promo code", promo: r, status: r.status })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const card = (k: Plan) => {
    const c = PLAN_CONFIG[k], dark = k === "yearly", current = v.plan === k;
    return (
      <section key={k} className={`card plan-card${dark ? " dark" : ""}`} aria-label={`${c.label} plan`}>
        <div className="plan-top"><h2>{c.label}</h2>{current && <span className="status-pill pill-done">Your plan</span>}</div>
        <p className="plan-price">Rs {c.pricePkr.toLocaleString("en-US")}{k !== "free" && <small>{k === "monthly" ? "a month" : "a year"}</small>}</p>
        <p className="plan-sub">{k === "free" ? "See how CME works" : k === "monthly" ? "Paid month by month" : `Works out at Rs ${Math.round(c.pricePkr / 12)} a month`}</p>
        <ul className="ticks">{FEATURES[k].map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}</ul>
        {k !== "free" && (current ? <Link className={`btn-link block${dark ? " light" : ""}`} href={`/plans/pay?plan=${k}`}>Renew {c.label}</Link>
          : <Link className={`btn-link block${dark ? " light" : " ghost"}`} href={`/plans/pay?plan=${k}`}>Choose {c.label}</Link>)}
      </section>);
  };
  return (
    <>
      <h1 className="page-title">Plans</h1>
      <div className="pay-status" role="status">
        {sp.submitted && <p className="notice ok">Thank you, your payment proof was sent. Your plan starts after the team verifies it.</p>}
        {(sp.activated === "monthly" || sp.activated === "yearly") && <p className="notice ok">Promo code applied. Your {PLAN_CONFIG[sp.activated].label} plan is active now.</p>}
        {!sp.submitted && last?.status === "pending" && <p className="notice info"><b>Pending verification.</b> Your {PLAN_CONFIG[last.plan as Plan].label} payment is waiting for the team to check it.</p>}
        {last?.status === "rejected" && <p className="notice"><b>Your last payment could not be verified:</b> {last.reject_reason} <Link href={`/plans/pay?plan=${last.plan}`}>Try again</Link> or <Link href="/contact">talk to a real person</Link>.</p>}
        {sub && v.plan !== "free" && <p className="muted">Your {PLAN_CONFIG[v.plan].label} plan is active until <b>{pktDay(sub.ends_at)}</b>.</p>}
      </div>
      <div className="plans">{card("free")}{card("monthly")}{card("yearly")}</div>
      <div className="sec-head"><h2>How payment works</h2></div>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.t}><b>{i + 1}</b><span><h3>{s.t}</h3><p>{s.d}</p></span></li>))}
      </ol>
      <p className="muted small" style={{ marginTop: 16 }}>Each account works on 1 laptop and 1 mobile or iPad.</p>
      {history.length > 0 && (<>
        <div className="sec-head"><h2>Payment history</h2></div>
        <div className="card table-wrap"><table className="t"><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Paid by</th><th>Promo code</th><th>Status</th></tr></thead><tbody>
          {history.map((h, i) => (
            <tr key={i}><td>{pktDay(h.at)}</td><td>{PLAN_CONFIG[h.plan].label}</td>
              <td>{h.promo && h.promo.discount_percent > 0 && <><s className="muted">Rs {h.promo.list_price_pkr.toLocaleString("en-US")}</s> </>}Rs {h.amount.toLocaleString("en-US")}</td>
              <td>{h.how}</td><td>{h.promo ? `${h.promo.code}, ${h.promo.discount_percent}% off` : ""}</td><td>{STATUS[h.status] ?? h.status}</td></tr>))}
        </tbody></table></div>
      </>)}
    </>
  );
}

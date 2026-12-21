import Link from "next/link";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AI_PITCH, FREE_PREVIEW, PLAN_CONFIG, type Plan } from "@/lib/plans";

const FEATURES: Record<Plan, string[]> = {
  free: [`${FREE_PREVIEW.mcqs} MCQs and ${FREE_PREVIEW.notes} notes, fixed preview`, "Every premium feature visible, locked", "Syllabus tracker and study streak"],
  monthly: ["Full MCQ bank with every option explained", "All lecture, textbook and revision notes", "Quiz Builder and mock exams", AI_PITCH.monthly],
  yearly: ["Everything in Monthly", AI_PITCH.yearly, "Full syllabus tracker and progress"],
};
const STEPS = [
  { icon: "crown", t: "Choose a plan", d: "Pick Monthly or Yearly." },
  { icon: "card", t: "Pay by Easypaisa or bank transfer", d: "Send the amount to the account shown." },
  { icon: "upload", t: "Upload screenshot and transaction ID", d: "The team matches it to the receiving account." },
  { icon: "check", t: "Activated after review", d: "Your plan starts when the team confirms the payment." },
] as const;

const STATUS: Record<string, string> = { pending: "Waiting for verification", verified: "Verified", rejected: "Not verified", applied: "Activated", released: "Code released" };
const day = (t: string) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });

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
        {dark && <span className="plan-flag">Lowest monthly cost</span>}
        <div className="row" style={{ margin: 0, alignItems: "center" }}><h2>{c.label}</h2>{current && <span className="status-pill pill-done">✓ Current</span>}</div>
        <p className="plan-price">Rs {c.pricePkr.toLocaleString("en-US")}<small>{k === "monthly" ? " /month" : k === "yearly" ? " /year" : ""}</small></p>
        <p className="plan-sub">{k === "free" ? "See how CME works" : k === "monthly" ? "Paid month by month" : `Rs ${Math.round(c.pricePkr / 12)} a month, for the whole year`}</p>
        <div className="ai-box">
          <b><Icon name="bot" size={16} /> AI Tutor</b>
          <p style={{ margin: "8px 0 0" }}>{k === "free" ? <><Icon name="lock" size={15} /> Not included on Free</> : AI_PITCH[k]}</p>
        </div>
        <ul className="ticks">{FEATURES[k].map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}</ul>
        {k === "free" ? <span className="btn-link ghost block" aria-disabled="true" style={{ opacity: .6 }}>{current ? "Your current plan" : "Free preview"}</span>
          : current ? <Link className="btn-link block" href={`/plans/pay?plan=${k}`}>Renew {c.label}</Link>
          : <Link className={`btn-link block${dark ? " light" : " dark"}`} href={`/plans/pay?plan=${k}`}>Choose {c.label}</Link>}
      </section>);
  };
  return (
    <>
      <h1 className="page-title">Choose your plan</h1>
      <p className="lede">Start free. Upgrade when you want every MCQ, note and mock exam.</p>
      <div className="pay-status" role="status">
        {sp.submitted && <p className="notice ok">Thank you — your payment proof was sent. Your plan starts after the team verifies it.</p>}
        {(sp.activated === "monthly" || sp.activated === "yearly") && <p className="notice ok">Promo code applied — your {PLAN_CONFIG[sp.activated].label} plan is active now.</p>}
        {!sp.submitted && last?.status === "pending" && <p className="notice info"><b>Pending verification.</b> Your {PLAN_CONFIG[last.plan as Plan].label} payment is waiting for the team to check it.</p>}
        {last?.status === "rejected" && <p className="notice"><b>Your last payment could not be verified:</b> {last.reject_reason} <Link href={`/plans/pay?plan=${last.plan}`}>Try again</Link> or <Link href="/contact">talk to a real person</Link>.</p>}
        {sub && v.plan !== "free" && <p className="muted">Your {PLAN_CONFIG[v.plan].label} plan is active until <b>{new Date(sub.ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</b>.</p>}
      </div>
      <div className="plans">{card("free")}{card("monthly")}{card("yearly")}</div>
      <div className="sec-head"><h2>How payment works</h2></div>
      <div className="steps">
        {STEPS.map((s, i) => (
          <div key={s.t} className="card step"><span className="icon-tile sm" style={{ background: "var(--blue-50)", color: "var(--blue-600)" }}><Icon name={s.icon} size={20} /></span>
            <div><span className="muted small">Step {i + 1}</span><h3>{s.t}</h3><p className="muted small" style={{ margin: 0 }}>{s.d}</p></div></div>))}
      </div>
      <p className="muted small" style={{ marginTop: 14 }}>Each account works on 1 laptop and 1 mobile or iPad.</p>
      {history.length > 0 && (<>
        <div className="sec-head"><h2>Payment history</h2></div>
        <div className="card table-wrap"><table className="t"><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Paid by</th><th>Promo code</th><th>Status</th></tr></thead><tbody>
          {history.map((h, i) => (
            <tr key={i}><td>{day(h.at)}</td><td>{PLAN_CONFIG[h.plan].label}</td>
              <td>{h.promo && h.promo.discount_percent > 0 && <><s className="muted">Rs {h.promo.list_price_pkr.toLocaleString("en-US")}</s> </>}Rs {h.amount.toLocaleString("en-US")}</td>
              <td>{h.how}</td><td>{h.promo ? `${h.promo.code} · ${h.promo.discount_percent}% off` : "—"}</td><td>{STATUS[h.status] ?? h.status}</td></tr>))}
        </tbody></table></div>
      </>)}
    </>
  );
}

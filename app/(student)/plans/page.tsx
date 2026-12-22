import { Fragment } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AI_PITCH, PLAN_CONFIG, type Plan } from "@/lib/plans";
import { countLine, getCatalog } from "@/lib/student/catalog";
import { pktDay } from "@/lib/time";

const FEATURES: Record<"monthly" | "yearly", string[]> = {
  monthly: ["Every published MCQ, with all options explained", "Lecture, textbook and revision notes", "Quiz Builder and Mock Exams", AI_PITCH.monthly],
  yearly: ["Everything in Monthly", AI_PITCH.yearly, "One payment covers the whole year"],
};
/** What each plan opens. Free / Monthly / Yearly. */
const COMPARE: [string, string | boolean, string | boolean, string | boolean][] = [
  ["MCQs with every option explained", "Preview", true, true],
  ["Lecture, textbook and revision notes", "Preview", true, true],
  ["Quiz Builder", false, true, true],
  ["Mock Exams", false, true, true],
  ["AI Tutor with sources", false, "Daily study", "Higher limits"],
  ["Weak topics worked out for you", false, true, true],
  ["Syllabus tracker and streak", true, true, true],
];

const STATUS: Record<string, string> = { pending: "Waiting for verification", verified: "Verified", rejected: "Not verified", applied: "Activated", released: "Code released" };

export default async function Plans({ searchParams }: { searchParams: Promise<{ submitted?: string; activated?: string }> }) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  const [{ data: pays }, { data: sub }, { data: promos }, cat] = await Promise.all([
    sb.from("payments").select("id, plan, amount_pkr, method, status, reject_reason, created_at").order("created_at", { ascending: false }).limit(20),
    sb.from("subscriptions").select("plan, ends_at").eq("status", "active").gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("promo_redemptions").select("code, discount_percent, plan, list_price_pkr, amount_pkr, payment_id, status, created_at").order("created_at", { ascending: false }).limit(20), // empty until 0019 runs
    getCatalog(),
  ]);
  const last = pays?.[0];
  const promoOf = new Map((promos ?? []).filter((r) => r.payment_id).map((r) => [r.payment_id, r]));
  const history = [
    ...(pays ?? []).map((p) => ({ at: p.created_at, plan: p.plan as Plan, amount: p.amount_pkr, how: p.method === "bank" ? "Bank transfer" : "Easypaisa", promo: promoOf.get(p.id), status: p.status })),
    ...(promos ?? []).filter((r) => !r.payment_id).map((r) => ({ at: r.created_at, plan: r.plan as Plan, amount: r.amount_pkr, how: "Promo code", promo: r, status: r.status })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const lib = cat.topics.reduce((t, x) => { const c = cat.countOf(x.id); return { mcqs: t.mcqs + c.mcqs, notes: t.notes + c.notes }; }, { mcqs: 0, notes: 0 });
  const card = (k: "monthly" | "yearly") => {
    const c = PLAN_CONFIG[k], best = k === "yearly", current = v.plan === k;
    return (
      <section key={k} className={`plan-card${best ? " best" : ""}`} aria-label={`${c.label} plan`}>
        <div className="plan-top"><h2>{c.label}</h2>{current ? <span className="status-pill pill-done">Your plan</span> : best && <span className="best-tag">Best value</span>}</div>
        <p className="plan-price">Rs {c.pricePkr.toLocaleString("en-US")}<small>{best ? "a year" : "a month"}</small></p>
        <p className="plan-sub">{best ? `Works out at Rs ${Math.round(c.pricePkr / 12)} a month. Ends after 12 months and never renews by itself.` : "Ends after one month and never renews by itself."}</p>
        <ul className="ticks">{FEATURES[k].map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}</ul>
        <Link className={`btn-link block${best ? "" : " ghost"}`} href={`/plans/pay?plan=${k}`}>{current ? "Renew" : "Choose"} {c.label}</Link>
      </section>);
  };
  const cell = (x: string | boolean) => <td>{x === true ? <><Icon name="check" size={18} /><span className="sr-only">Included</span></> : x === false ? <span className="no">Not included</span> : x}</td>;
  return (
    <>
      <h1 className="page-title">Plans</h1>
      <p className="lede" style={{ marginBottom: 0 }}>Pay by Easypaisa or bank transfer. Your plan starts once the team has checked the payment.</p>
      <div className="pay-status" role="status">
        {sp.submitted && <p className="notice ok">Thank you, your payment proof was sent. Your plan starts after the team verifies it.</p>}
        {(sp.activated === "monthly" || sp.activated === "yearly") && <p className="notice ok">Promo code applied. Your {PLAN_CONFIG[sp.activated].label} plan is active now.</p>}
        {!sp.submitted && last?.status === "pending" && <p className="notice info"><b>Pending verification.</b> Your {PLAN_CONFIG[last.plan as Plan].label} payment is waiting for the team to check it.</p>}
        {last?.status === "rejected" && <p className="notice"><b>Your last payment could not be verified:</b> {last.reject_reason} <Link href={`/plans/pay?plan=${last.plan}`}>Try again</Link> or <Link href="/contact">talk to a real person</Link>.</p>}
        {sub && v.plan !== "free" && <p className="muted">Your {PLAN_CONFIG[v.plan].label} plan is active until <b>{pktDay(sub.ends_at)}</b>.</p>}
      </div>
      <div className="plans">{card("monthly")}{card("yearly")}</div>
      <p className="free-line"><b>Free</b><span>A preview of the notes and MCQs, with the syllabus tracker and streak. Costs nothing and has no end date.</span>{v.plan === "free" && <span className="status-pill">Your plan</span>}</p>
      <div className="sec-head"><h2>What each plan opens</h2></div>
      <div className="table-wrap"><table className="t compare"><thead><tr><th><span className="sr-only">Feature</span></th><th>Free</th><th>Monthly</th><th>Yearly</th></tr></thead><tbody>
        {COMPARE.map(([l, ...x]) => <tr key={l}><td>{l}</td>{x.map((y, i) => <Fragment key={i}>{cell(y)}</Fragment>)}</tr>)}
      </tbody></table></div>
      <p className="muted small" style={{ marginTop: 12 }}>{countLine(lib) ? `Published so far: ${countLine(lib)}.` : "Topics open as the CME team publishes them."} Each account works on 1 laptop and 1 mobile or iPad.</p>
      {history.length > 0 && (<>
        <div className="sec-head"><h2>Payment history</h2></div>
        <div className="table-wrap"><table className="t"><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Paid by</th><th>Promo code</th><th>Status</th></tr></thead><tbody>
          {history.map((h, i) => (
            <tr key={i}><td>{pktDay(h.at)}</td><td>{PLAN_CONFIG[h.plan].label}</td>
              <td>{h.promo && h.promo.discount_percent > 0 && <><s className="muted">Rs {h.promo.list_price_pkr.toLocaleString("en-US")}</s> </>}Rs {h.amount.toLocaleString("en-US")}</td>
              <td>{h.how}</td><td>{h.promo ? `${h.promo.code}, ${h.promo.discount_percent}% off` : ""}</td><td>{STATUS[h.status] ?? h.status}</td></tr>))}
        </tbody></table></div>
      </>)}
    </>
  );
}

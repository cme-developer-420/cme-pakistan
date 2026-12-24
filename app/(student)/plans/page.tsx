import Link from "@/components/Link";
import { Icon } from "@/components/Icon";
import { PlanCards } from "@/components/PlanCards";
import { PageHead } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PLAN_CONFIG, REJECT_REASONS, type Plan } from "@/lib/plans";
import { countLine, getCatalog } from "@/lib/student/catalog";
import { pktDay } from "@/lib/time";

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
  return (
    <>
      <PageHead icon="crown" title="Choose your plan" text="Pay by Easypaisa or bank transfer. Your plan starts once the team has checked the payment." />
      <div className="pay-status" role="status">
        {sp.submitted && <p className="notice ok">Thank you, your payment proof was sent. Your plan starts after the team verifies it.</p>}
        {(sp.activated === "monthly" || sp.activated === "yearly") && <p className="notice ok">{`Promo code applied. Your ${PLAN_CONFIG[sp.activated].label} plan is active now.`}</p>}
        {!sp.submitted && last?.status === "pending" && <p className="notice info"><b>Pending verification.</b>{` Your ${PLAN_CONFIG[last.plan as Plan].label} payment is waiting for the team to check it.`}</p>}
        {last?.status === "rejected" && <div className="notice pay-note"><Icon name="alert" size={22} /><p><b>Your last payment could not be verified.</b>{` ${REJECT_REASONS.find((r) => r === last.reject_reason) ?? "The details did not match a payment we received."} Please check the transaction ID and the amount, then send the proof again.`}</p><div className="title-side"><Link className="btn-ghost" href="/contact">Help &amp; Support</Link><Link className="btn" href={`/plans/pay?plan=${last.plan}`}>Try again</Link></div></div>}
        {sub && v.plan !== "free" && <p className="muted">{`Your ${PLAN_CONFIG[v.plan].label} plan is active until `}<b>{pktDay(sub.ends_at)}</b>.</p>}
      </div>
      <PlanCards current={v.plan} />
      <p className="muted small plan-foot">{`${countLine(lib) ? `Published so far: ${countLine(lib)}.` : "Topics open as the CME team publishes them."} Each account works on 1 laptop and 1 mobile or iPad.`}</p>
      {history.length > 0 && (<>
        <section className="card" aria-label="Payment history"><h2>Payment history</h2><div className="table-wrap"><table className="t"><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Paid by</th><th>Promo code</th><th>Status</th></tr></thead><tbody>
          {history.map((h, i) => (
            <tr key={i}><td>{pktDay(h.at)}</td><td>{PLAN_CONFIG[h.plan].label}</td>
              <td>{h.promo && h.promo.discount_percent > 0 && <><s className="muted">Rs {h.promo.list_price_pkr.toLocaleString("en-US")}</s> </>}Rs {h.amount.toLocaleString("en-US")}</td>
              <td>{h.how}</td><td>{h.promo ? `${h.promo.code}, ${h.promo.discount_percent}% off` : ""}</td><td>{STATUS[h.status] ?? h.status}</td></tr>))}
        </tbody></table></div></section>
      </>)}
    </>
  );
}

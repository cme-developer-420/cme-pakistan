import Link from "next/link";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PLAN_CONFIG } from "@/lib/plans";
import { submitPayment } from "./actions";

export const dynamic = "force-dynamic";

export default async function Pay({ searchParams }: { searchParams: Promise<{ plan?: string; error?: string }> }) {
  await requireViewer();
  const sp = await searchParams;
  const plan = sp.plan === "yearly" ? "yearly" : "monthly";
  const c = PLAN_CONFIG[plan];
  const sb = await createClient();
  const [{ data: settings }, { data: pending }] = await Promise.all([
    sb.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details"]),
    sb.from("payments").select("id, plan, created_at").eq("status", "pending").limit(1).maybeSingle(),
  ]);
  const d = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value.trim()]));
  const methods = ([["easypaisa", "Easypaisa"], ["bank", "Bank transfer"]] as const).filter(([k]) => d[`${k}_details`]);

  return (
    <>
      <Link href="/plans" className="back-link"><Icon name="back" size={16} /> Plans</Link>
      <h1 className="page-title">Pay for {c.label}</h1>
      <p className="lede">Rs {c.pricePkr.toLocaleString("en-US")} {plan === "monthly" ? "for one month" : "for one year"}. Your plan starts after the team checks the payment against the receiving account.</p>
      {sp.error && <p className="error" role="alert">{sp.error}</p>}
      {pending ? (
        <section className="card" style={{ maxWidth: 640 }}>
          <p className="notice info" role="status"><b>Pending verification.</b> Your {PLAN_CONFIG[pending.plan as "monthly" | "yearly"].label} payment sent on {new Date(pending.created_at).toLocaleDateString("en-GB")} is waiting for the team to check it. You don&apos;t need to send it again.</p>
        </section>
      ) : methods.length === 0 ? (
        <section className="card" style={{ maxWidth: 640 }}>
          <h2>Payment details coming soon</h2>
          <p className="muted">The bank and Easypaisa account details have not been added yet. Please <Link href="/contact">talk to a real person</Link> to pay.</p>
        </section>
      ) : (
        <div className="pay-grid">
          <section className="card" aria-label="Where to send the payment">
            <h2>1. Send Rs {c.pricePkr.toLocaleString("en-US")}</h2>
            {methods.map(([k, l]) => (
              <div key={k} className="pay-account"><b>{l}</b><p>{d[`${k}_details`]}</p></div>
            ))}
            <p className="muted small">Keep the receipt. The screenshot alone is not proof — the team matches the transaction ID and amount with the receiving account.</p>
          </section>
          <form className="card form" action={submitPayment} aria-label="Send payment proof">
            <h2>2. Send the proof</h2>
            <input type="hidden" name="plan" value={plan} />
            <fieldset className="radio-row"><legend>How did you pay?</legend>
              {methods.map(([k, l], i) => <label key={k} className="chip-radio"><input type="radio" name="method" value={k} defaultChecked={i === 0} required /> {l}</label>)}
            </fieldset>
            <label>Transaction ID<input name="transaction_id" required minLength={4} maxLength={64} autoComplete="off" placeholder="As shown on the receipt" /></label>
            <label>Screenshot of the payment<input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required /></label>
            <button className="btn-primary">Send for verification</button>
            <p className="muted small" style={{ margin: 0 }}>Each transaction ID can be used once. Screenshots are private and deleted after the team has checked them.</p>
          </form>
        </div>
      )}
    </>
  );
}

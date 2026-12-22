import Link from "next/link";
import { Icon } from "@/components/Icon";
import { allowRate, requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLAN_CONFIG, isMissingFn, normalizePromo, promoMessage } from "@/lib/plans";
import { pktDay } from "@/lib/time";
import { redeemFreePromo, submitPayment } from "./actions";

export const dynamic = "force-dynamic";

const rs = (n: number) => `Rs ${n.toLocaleString("en-US")}`;

export default async function Pay({ searchParams }: { searchParams: Promise<{ plan?: string; error?: string; code?: string }> }) {
  const v = await requireViewer();
  const sp = await searchParams;
  const plan = sp.plan === "yearly" ? "yearly" : "monthly";
  const c = PLAN_CONFIG[plan];
  const sb = await createClient();
  const [{ data: settings }, { data: pending }] = await Promise.all([
    sb.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details", "contact_number"]),
    sb.from("payments").select("id, plan, created_at").eq("status", "pending").limit(1).maybeSingle(),
  ]);
  const d = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value.trim()]));
  const contact = d.contact_number || (process.env.NEXT_PUBLIC_CME_CONTACT_NUMBER ?? "").trim();
  const methods = ([["easypaisa", "Easypaisa"], ["bank", "Bank transfer"]] as const).filter(([k]) => d[`${k}_details`]);

  // Promo code: checked on the server only (price comes from PLAN_CONFIG, never the browser).
  const typed = typeof sp.code === "string" ? sp.code.trim().slice(0, 40) : "";
  const code = normalizePromo(typed);
  let promo: { discount: number; amount: number } | null = null, promoError = "";
  if (typed) {
    if (!code) promoError = promoMessage("not_found", c.label);
    else if (!(await allowRate("promo", v.id))) promoError = "Too many promo code tries. Please try again in an hour.";
    else {
      const { data, error } = await createAdminClient().rpc("promo_quote", { p_student: v.id, p_code: code, p_plan: plan, p_list_price: c.pricePkr });
      const row = (data as { result: string; discount_percent: number; amount_pkr: number }[] | null)?.[0];
      if (row?.result === "ok") promo = { discount: row.discount_percent, amount: row.amount_pkr };
      else promoError = promoMessage(isMissingFn(error) ? "missing" : row?.result ?? "error", c.label);
    }
  }
  const price = promo ? promo.amount : c.pricePkr;
  const free = promo?.discount === 100;

  return (
    <>
      <Link href="/plans" className="back-link"><Icon name="back" size={16} /> Plans</Link>
      <h1 className="page-title">Pay for {c.label}</h1>
      <p className="lede">
        {promo && promo.discount > 0 ? <><s>{rs(c.pricePkr)}</s> <b>{rs(price)}</b></> : rs(price)} {plan === "monthly" ? "for one month" : "for one year"}.
        {free ? " Your promo code covers the full price, so there is nothing to pay." : " Your plan starts after the team checks the payment against the receiving account."}
      </p>
      {sp.error && <p className="error" role="alert">{sp.error}</p>}

      <section className="card promo-card" aria-label="Promo code">
        {promo ? (
          <div className="promo-applied" role="status">
            <Icon name="check" size={18} />
            <span><b>{code}</b> applied, {promo.discount}% off. You pay <b>{rs(price)}</b>.</span>
            <Link href={`/plans/pay?plan=${plan}`} className="link-btn small">Remove</Link>
          </div>
        ) : (
          <form className="promo-form" action="/plans/pay">
            <input type="hidden" name="plan" value={plan} />
            <label htmlFor="promo-code">Have a promo code?</label>
            <div className="chat-row">
              <input id="promo-code" name="code" defaultValue={typed} maxLength={32} autoComplete="off" autoCapitalize="characters" placeholder="Enter code" required />
              <button className="btn-ghost">Apply</button>
            </div>
            {promoError && <p className="error" role="alert" style={{ margin: 0 }}>{promoError}</p>}
          </form>
        )}
      </section>

      {free ? (
        <form className="card form" action={redeemFreePromo} style={{ maxWidth: 640 }} aria-label="Activate with promo code">
          <input type="hidden" name="plan" value={plan} />
          <input type="hidden" name="code" value={code} />
          <h2>Activate {c.label} now</h2>
          <p className="muted" style={{ margin: 0 }}>Promo code <b>{code}</b> gives you the {c.label} plan free. It starts as soon as you press the button. Each code works once per student.</p>
          <button className="btn-primary">Activate {c.label}</button>
        </form>
      ) : pending ? (
        <section className="card" style={{ maxWidth: 640 }}>
          <p className="notice info" role="status"><b>Pending verification.</b> Your {PLAN_CONFIG[pending.plan as "monthly" | "yearly"].label} payment sent on {pktDay(pending.created_at)} is waiting for the team to check it. You don&apos;t need to send it again.</p>
        </section>
      ) : methods.length === 0 ? (
        <section className="card" style={{ maxWidth: 640 }}>
          <h2>Payment details coming soon</h2>
          <p className="muted" style={{ margin: 0 }}>
            The bank and Easypaisa account details have not been added yet. {contact ? <>Call or message the CME team on <b>{contact}</b> to pay.</> : <>Please <Link href="/contact">talk to a real person</Link> to pay.</>}
          </p>
        </section>
      ) : (
        <div className="pay-grid">
          <section className="card" aria-label="Where to send the payment">
            <h2>1. Send {rs(price)}</h2>
            {methods.map(([k, l]) => (
              <div key={k} className="pay-account"><b>{l}</b><p>{d[`${k}_details`]}</p></div>
            ))}
            <p className="muted small">Keep the receipt. The screenshot alone is not proof: the team matches the transaction ID and amount with the receiving account.</p>
            {contact && <p className="muted small" style={{ margin: 0 }}>Questions about paying? Call or message <b>{contact}</b>.</p>}
          </section>
          <form className="card form" action={submitPayment} aria-label="Send payment proof">
            <h2>2. Send the proof</h2>
            <input type="hidden" name="plan" value={plan} />
            {promo && <input type="hidden" name="code" value={code} />}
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

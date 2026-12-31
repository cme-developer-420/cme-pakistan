import Link from "@/components/Link";
import { CopyButton } from "@/components/CopyButton";
import { ActionForm, GetForm, StillNeeded, SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { Crumbs } from "@/components/ui";
import { WhatsAppButton } from "@/components/WhatsApp";
import { whatsAppUrl } from "@/lib/auth/validate";
import { allowRate, requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLAN_CONFIG, PLAN_POINTS, isMissingFn, normalizePromo, promoMessage } from "@/lib/plans";
import { pktDay } from "@/lib/time";
import { redeemFreePromo, submitPayment } from "./actions";

export const dynamic = "force-dynamic";

/** What Copy puts on the clipboard: the account number of a line when it has one, else the text after its label. */
const copyValue = (line: string) => (/PK\d{2}[A-Z0-9 ]{16,}|\d[\d -]{6,}\d/i.exec(line)?.[0] ?? line.split(/:\s*/).slice(-1)[0]).trim();
const rs = (n: number) => `Rs ${n.toLocaleString("en-US")}`;

export default async function Pay({ searchParams }: { searchParams: Promise<{ plan?: string; code?: string }> }) {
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
  const number = d.contact_number || (process.env.NEXT_PUBLIC_CME_CONTACT_NUMBER ?? "").trim(), contact = whatsAppUrl(number);
  const methods = ([["easypaisa", "Easypaisa"], ["bank", "Bank transfer"]] as const).filter(([k]) => d[`${k}_details`]);

  // Promo code: checked on the server only (price comes from PLAN_CONFIG, never the browser).
  const typed = typeof sp.code === "string" ? sp.code.trim().slice(0, 40) : "";
  const code = normalizePromo(typed);
  let promo: { discount: number; amount: number } | null = null, promoError = "";
  if (typed && !v.preview) {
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

  const yearly = plan === "yearly", waiting = !free && !!pending;
  const step = (n: number, t: string) => <h2>{`${n}. ${t}`}</h2>;

  return (
    <>
      <Crumbs items={[["Plans", "/plans"]]} />
      <h1 className="page-title">{free ? `Activate ${c.label}` : `Get ${c.label}`}</h1>
      <div className="pay-layout">
        <div>
          {free ? (
            <section className="pay-step">
              <h2>There is nothing to pay</h2>
              <ActionForm className="form" action={redeemFreePromo} aria-label="Activate with promo code">
                <input type="hidden" name="plan" value={plan} />
                <input type="hidden" name="code" value={code} />
                <p>Promo code <b>{code}</b>{` covers the full price. ${c.label} starts as soon as you press the button. Each code works once per student.`}</p>
                <SubmitButton className="btn-primary" busy="Activating…">{`Activate ${c.label}`}</SubmitButton>
              </ActionForm>
            </section>
          ) : waiting ? (
            <section className="pay-step">
              <h2>We have your payment</h2>
              <p className="notice info" role="status"><b>Pending verification.</b>{` Your ${PLAN_CONFIG[pending.plan as "monthly" | "yearly"].label} payment sent on ${pktDay(pending.created_at)} is waiting for the team to check it. You don't need to send it again.`}</p>
            </section>
          ) : methods.length === 0 ? (
            <section className="pay-step">
              <h2>How to pay</h2>
              <p style={{ margin: 0 }}>{contact ? "Text the CME team and they give you the account to pay into." : "Payments open when the team publishes its Easypaisa and bank accounts on this page. Until then, please do not send money to anyone who gives you an account number for CME."}</p>
              {contact && <div className="actions" style={{ marginTop: 16 }}><WhatsAppButton number={number} /></div>}
            </section>
          ) : (<>
            <section className="pay-step" aria-label="Where to send the payment">
              {step(1, `Send ${rs(price)}`)}
              {methods.map(([k, l]) => (
                <div key={k} className="acct"><b>{l}</b>
                  {d[`${k}_details`].split("\n").filter((x: string) => x.trim()).map((x: string) => <div key={x}><span>{x}</span><CopyButton value={copyValue(x)} what={x} /></div>)}
                </div>))}
              <p className="muted small" style={{ margin: "12px 0 0" }}>Keep the receipt. The team matches the transaction ID and amount with the receiving account, so a screenshot alone is not enough.</p>
            </section>
            <section className="pay-step">
              {step(2, "Send the proof")}
              <ActionForm className="form" action={submitPayment} aria-label="Send payment proof">
                <input type="hidden" name="plan" value={plan} />
                {promo && <input type="hidden" name="code" value={code} />}
                <fieldset className="radio-row" data-name="How you paid"><legend>How did you pay?</legend>
                  {methods.map(([k, l], i) => <label key={k} className="chip-radio"><input type="radio" name="method" value={k} defaultChecked={i === 0} required />{` ${l}`}</label>)}
                </fieldset>
                <label>Transaction ID<input name="transaction_id" required minLength={4} maxLength={64} autoComplete="off" placeholder="As shown on the receipt" /></label>
                <label>Screenshot of the payment<input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required /></label>
                <StillNeeded done="Ready to send." />
                <SubmitButton className="btn-primary" busy="Sending your proof…" complete>Send for verification</SubmitButton>
                <p className="muted small">Each transaction ID can be used once. Screenshots are private and removed once they are no longer needed.</p>
              </ActionForm>
            </section>
          </>)}
          {!free && (
            <section className="pay-step" aria-label="What happens next">
              <h2>What happens next</h2>
              <ol className="timeline">
                <li className={waiting ? "on" : undefined}><b>You send the payment and its proof</b><span>The amount, the transaction ID and a screenshot.</span></li>
                <li><b>The team checks it</b><span>They look for the same ID and amount in the CME account.</span></li>
                <li><b>{`${c.label} starts`}</b><span>{`Everything opens on this account, and the ${yearly ? "12 months are" : "month is"} counted from that day.`}</span></li>
              </ol>
            </section>)}
        </div>

        <aside className={`order${yearly ? " gold" : ""}`} aria-label="Order summary">
          <h2>{`${c.label} plan`}</h2>
          <ul className="ticks">{PLAN_POINTS[plan].map((u) => <li key={u}><Icon name="check" size={16} />{u}</li>)}</ul>
          <dl>
            <dt>{yearly ? "12 months" : "1 month"}</dt><dd>{promo && promo.discount > 0 ? <s>{rs(c.pricePkr)}</s> : rs(c.pricePkr)}</dd>
            {promo && promo.discount > 0 && <><dt>{`Promo ${code}`}</dt><dd>{`${promo.discount}% off`}</dd></>}
            <dt>Renewal</dt><dd>Never by itself</dd>
            <dt className="total">Total</dt><dd className="total">{rs(price)}</dd>
          </dl>
          <section className="promo" aria-label="Promo code">
            {promo ? (
              <div className="promo-applied" role="status">
                <Icon name="check" size={18} />
                <span><b>{code}</b>{` applied, ${promo.discount}% off. You pay `}<b>{rs(price)}</b>.</span>
                <Link href={`/plans/pay?plan=${plan}`} className="link-btn small">Remove</Link>
              </div>
            ) : (
              <GetForm className="promo-form" action="/plans/pay" scroll={false}>
                <input type="hidden" name="plan" value={plan} />
                <label htmlFor="promo-code">Promo code</label>
                <div className="chat-row">
                  <input id="promo-code" name="code" defaultValue={typed} maxLength={32} autoComplete="off" autoCapitalize="characters" placeholder="If you have one" required />
                  <SubmitButton className="btn-ghost" busy="Checking…">Apply</SubmitButton>
                </div>
                {promoError && <p className="error" role="alert" style={{ margin: 0 }}>{promoError}</p>}
              </GetForm>)}
          </section>
          <p className="muted small" style={{ margin: "20px 0 0" }}>{yearly ? <Link className="link" href="/plans/pay?plan=monthly">Pay monthly instead</Link> : <Link className="link" href="/plans/pay?plan=yearly">{`See Yearly, at Rs ${Math.round(PLAN_CONFIG.yearly.pricePkr / 12)} a month`}</Link>}{!contact && <><br /><Link className="link" href="/contact">Talk to a real person</Link></>}</p>
          {methods.length > 0 && contact && <div className="ask"><span>Questions about paying?</span><WhatsAppButton number={number} className="btn-ghost wa" /></div>}
        </aside>
      </div>
    </>
  );
}

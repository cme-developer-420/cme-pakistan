import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { pktDayTime } from "@/lib/time";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { REJECT_REASONS } from "@/lib/plans";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { rejectPayment, verifyPayment } from "../../actions";

export const dynamic = "force-dynamic";

/** Screenshot + transaction ID + amount side by side; the screenshot only through a 5-minute signed link. */
export default async function PaymentCheck({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireAdmin(["operations", "superadmin"]);
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createAdminClient();
  const { data: p } = await db.from("payments").select("id, student_id, plan, amount_pkr, method, transaction_id, status, reject_reason, screenshot_r2_key, screenshot_purged_at, created_at, verified_at").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: s }, { data: bank }, { data: promo }] = await Promise.all([
    db.from("profiles").select("display_name, whatsapp, college, university").eq("id", p.student_id).single(),
    db.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details"]),
    db.from("promo_redemptions").select("code, discount_percent, list_price_pkr").eq("payment_id", p.id).maybeSingle(),
  ]);
  const shot = p.screenshot_r2_key && r2Configured() ? await r2SignedUrl(p.screenshot_r2_key, 300) : null;
  const account = (bank ?? []).find((b) => b.key === `${p.method}_details`)?.value ?? "";
  return (
    <>
      <Link href="/admin/students?tab=payments" className="back-link"><Icon name="back" size={16} /> Payments to check</Link>
      <div className="page-head"><h1>Check payment</h1></div>
      {sp.error && <p className="error" role="alert">{sp.error}</p>}
      <div className="pay-grid">
        <section className="card">
          <h2>Screenshot</h2>
          {shot ? <img className="shot" src={shot} alt={`Payment screenshot sent by ${s?.display_name}`} /> // eslint-disable-line @next/next/no-img-element
            : <p className="muted">{p.screenshot_purged_at ? "Screenshot deleted after the retention period (payment record kept)." : "No screenshot available."}</p>}
        </section>
        <section className="card">
          <dl className="kv">
            <dt>Student</dt><dd><Link href={`/admin/students/${p.student_id}`}><b>{s?.display_name}</b></Link><br /><span className="muted">{`${s?.whatsapp ?? ""} · ${s?.college ?? ""}, ${s?.university ?? ""}`}</span></dd>
            <dt>Plan</dt><dd>{p.plan === "yearly" ? "Yearly" : "Monthly"}</dd>
            <dt>Amount</dt><dd><b>{`Rs ${p.amount_pkr.toLocaleString("en-US")}`}</b>{promo && <><br /><span className="muted small">{`Promo code ${promo.code ?? ""}: ${promo.discount_percent ?? ""}% off Rs ${promo.list_price_pkr.toLocaleString("en-US")}`}</span></>}</dd>
            <dt>Method</dt><dd>{p.method === "bank" ? "Bank transfer" : "Easypaisa"}{account && <><br /><span className="muted small" style={{ whiteSpace: "pre-wrap" }}>{account}</span></>}</dd>
            <dt>Transaction ID</dt><dd><code style={{ fontSize: 16 }}>{p.transaction_id}</code></dd>
            <dt>Sent</dt><dd>{pktDayTime(p.created_at)}</dd>
            <dt>Status</dt><dd>{`${p.status ?? ""}${p.reject_reason ? ` — ${p.reject_reason}` : ""}`}</dd>
          </dl>
          {p.status === "pending" && (<>
            <form action={verifyPayment} className="form">
              <input type="hidden" name="id" value={p.id} />
              <label className="check"><input type="checkbox" name="checked" value="1" required /> I found Rs {p.amount_pkr.toLocaleString("en-US")} with this transaction ID in the receiving account (the screenshot alone is not proof).</label>
              <SubmitButton className="btn-primary" busy="Activating…">Verified, activate plan</SubmitButton>
            </form>
            <form action={rejectPayment} className="form">
              <input type="hidden" name="id" value={p.id} />
              <label>Reason the student will see<select name="reason" required defaultValue=""><option value="" disabled>Choose a reason</option>{REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              <SubmitButton className="btn-ghost" busy="Saving…">Reject</SubmitButton>
            </form>
          </>)}
        </section>
      </div>
    </>
  );
}

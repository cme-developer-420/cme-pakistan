"use server";

import { redirect } from "next/navigation";
import { allowRate, requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { storeImage } from "@/lib/admin/images";
import { audit } from "@/lib/audit";
import { PLAN_CONFIG, isMissingFn, normalizePromo, promoMessage } from "@/lib/plans";

const back = (plan: string, error: string, code = "") =>
  redirect(`/plans/pay?plan=${plan}${code ? `&code=${encodeURIComponent(code)}` : ""}&error=${encodeURIComponent(error)}`);

/** 100% code: the plan starts at once, no payment or screenshot. Limit + once-per-student are enforced in the database. */
export async function redeemFreePromo(fd: FormData) {
  const v = await requireViewer();
  const plan = fd.get("plan") === "yearly" ? "yearly" : "monthly";
  const code = normalizePromo(fd.get("code"));
  if (!code) back(plan, promoMessage("not_found", PLAN_CONFIG[plan].label));
  if (!(await allowRate("promo", v.id))) back(plan, "Too many promo code tries. Please try again in an hour.");
  const { data, error } = await createAdminClient().rpc("promo_redeem_free", { p_student: v.id, p_code: code, p_plan: plan, p_list_price: PLAN_CONFIG[plan].pricePkr });
  const row = (data as { result: string; subscription_id: string | null }[] | null)?.[0];
  if (error || !row || row.result !== "ok") {
    const result = isMissingFn(error) ? "missing" : row?.result ?? "error";
    return back(plan, promoMessage(result, PLAN_CONFIG[plan].label), result === "not_free" ? code : "");
  }
  await audit(v.id, "promo.redeemed", "subscriptions", row.subscription_id ?? "", { code, plan, discount_percent: 100 });
  redirect(`/plans?activated=${plan}`);
}

/** Student submits screenshot + transaction ID. The plan is NOT activated here — an admin verifies first.
 *  With a promo code, the payment row (reduced amount) and the redemption are saved in one database transaction. */
export async function submitPayment(fd: FormData) {
  const v = await requireViewer();
  const plan = fd.get("plan") === "yearly" ? "yearly" : "monthly";
  const method = String(fd.get("method"));
  const txn = String(fd.get("transaction_id") ?? "").trim();
  const file = fd.get("screenshot");
  const code = normalizePromo(fd.get("code"));
  const fail = (msg: string) => back(plan, msg, code);
  if (method !== "bank" && method !== "easypaisa") fail("Choose how you paid.");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{3,63}$/.test(txn)) fail("Enter the transaction ID exactly as shown on your receipt (4–64 letters/numbers).");
  if (!(file instanceof File) || file.size === 0) fail("Add a screenshot of the payment.");
  if (!(await allowRate("payment", v.id))) fail("Too many payment submissions. Please try again in an hour.");
  const db = createAdminClient();
  const { data: settings } = await db.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details"]);
  const details = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value.trim()]));
  if (!details[`${method}_details`]) fail("That payment method is not available yet.");
  const { count: pending } = await db.from("payments").select("id", { count: "exact", head: true }).eq("student_id", v.id).eq("status", "pending");
  if (pending) fail("You already have a payment waiting for verification. The team will check it soon.");
  if (!r2Configured()) fail("Uploads are not available right now. Please try again later.");

  let key: string;
  try { key = await storeImage(file as File, `payments/${v.id}`, 1600); }
  catch (e) { return fail((e as Error).message); }

  let paymentId: string | null = null, amount: number = PLAN_CONFIG[plan].pricePkr;
  if (code) {
    const { data, error } = await db.rpc("promo_submit_payment", {
      p_student: v.id, p_code: code, p_plan: plan, p_list_price: PLAN_CONFIG[plan].pricePkr, p_method: method, p_txn: txn, p_key: key,
    });
    const row = (data as { result: string; payment_id: string | null; amount_pkr: number }[] | null)?.[0];
    if (error || !row || row.result !== "ok" || !row.payment_id) {
      await r2Delete(key).catch(() => null); // never leave an orphaned upload
      const result = isMissingFn(error) ? "missing" : row?.result ?? "error";
      // a 100% code reaching here means the code changed since the page loaded: show it again so the student sees the new offer
      return back(plan, promoMessage(result, PLAN_CONFIG[plan].label), result === "is_free" ? code : "");
    }
    paymentId = row.payment_id; amount = row.amount_pkr;
  } else {
    const { data, error } = await db.from("payments").insert({
      student_id: v.id, plan, amount_pkr: amount, method, transaction_id: txn, screenshot_r2_key: key,
    }).select("id").single();
    if (error || !data) {
      await r2Delete(key).catch(() => null);
      return fail(error?.code === "23505" ? promoMessage("duplicate_txn", "") : "Could not save your payment. Please try again.");
    }
    paymentId = data.id;
  }
  await audit(v.id, "payment.submitted", "payments", paymentId!, { plan, method, amount_pkr: amount, ...(code ? { promo_code: code } : {}) });
  redirect("/plans?submitted=1");
}

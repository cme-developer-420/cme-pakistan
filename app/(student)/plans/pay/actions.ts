"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allowRate, requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { storeImage } from "@/lib/admin/images";
import { audit } from "@/lib/audit";
import type { FormMsg } from "@/components/Form";
import { PLAN_CONFIG, isMissingFn, normalizePromo, promoMessage } from "@/lib/plans";

const no = (error: string): FormMsg => ({ error });

/** 100% code: the plan starts at once, no payment or screenshot. Limit + once-per-student are enforced in the database. */
export async function redeemFreePromo(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const v = await requireViewer();
  const plan = fd.get("plan") === "yearly" ? "yearly" : "monthly";
  const code = normalizePromo(fd.get("code"));
  if (!code) return no(promoMessage("not_found", PLAN_CONFIG[plan].label));
  if (!(await allowRate("promo", v.id))) return no("Too many promo code tries. Please try again in an hour.");
  const { data, error } = await createAdminClient().rpc("promo_redeem_free", { p_student: v.id, p_code: code, p_plan: plan, p_list_price: PLAN_CONFIG[plan].pricePkr });
  const row = (data as { result: string; subscription_id: string | null }[] | null)?.[0];
  if (error || !row || row.result !== "ok") {
    const result = isMissingFn(error) ? "missing" : row?.result ?? "error";
    if (result === "not_free") redirect(`/plans/pay?plan=${plan}&code=${encodeURIComponent(code)}`); // the code changed since the page loaded: show its new price
    return no(promoMessage(result, PLAN_CONFIG[plan].label));
  }
  await audit(v.id, "promo.redeemed", "subscriptions", row.subscription_id ?? "", { code, plan, discount_percent: 100 });
  redirect(`/plans?activated=${plan}`);
}

/** Student submits screenshot + transaction ID. The plan is NOT activated here — an admin verifies first.
 *  With a promo code, the payment row (reduced amount) and the redemption are saved in one database transaction. */
export async function submitPayment(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const v = await requireViewer();
  const plan = fd.get("plan") === "yearly" ? "yearly" : "monthly";
  const method = String(fd.get("method"));
  const txn = String(fd.get("transaction_id") ?? "").trim();
  const file = fd.get("screenshot");
  const code = normalizePromo(fd.get("code"));
  if (method !== "bank" && method !== "easypaisa") return no("Choose how you paid.");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{3,63}$/.test(txn)) return no("Enter the transaction ID exactly as shown on your receipt (4–64 letters/numbers).");
  if (!(file instanceof File) || file.size === 0) return no("Add a screenshot of the payment.");
  if (!(await allowRate("payment", v.id))) return no("Too many payment submissions. Please try again in an hour.");
  const db = createAdminClient();
  const { data: settings } = await db.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details"]);
  const details = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value.trim()]));
  if (!details[`${method}_details`]) return no("That payment method is not available yet.");
  const { count: pending } = await db.from("payments").select("id", { count: "exact", head: true }).eq("student_id", v.id).eq("status", "pending");
  if (pending) return no("You already have a payment waiting for verification. The team will check it soon.");
  if (!r2Configured()) return no("Uploads are not available right now. Please try again later.");

  let key: string;
  try { key = await storeImage(file as File, `payments/${v.id}`, 1600); }
  catch (e) { return no((e as Error).message); }

  let paymentId: string | null = null, amount: number = PLAN_CONFIG[plan].pricePkr;
  if (code) {
    const { data, error } = await db.rpc("promo_submit_payment", {
      p_student: v.id, p_code: code, p_plan: plan, p_list_price: PLAN_CONFIG[plan].pricePkr, p_method: method, p_txn: txn, p_key: key,
    });
    const row = (data as { result: string; payment_id: string | null; amount_pkr: number }[] | null)?.[0];
    if (error || !row || row.result !== "ok" || !row.payment_id) {
      await r2Delete(key).catch(() => null); // never leave an orphaned upload
      const result = isMissingFn(error) ? "missing" : row?.result ?? "error";
      if (result === "is_free") redirect(`/plans/pay?plan=${plan}&code=${encodeURIComponent(code)}`); // the code changed since the page loaded: show the new offer
      revalidatePath("/plans/pay"); // the price beside the form is counted again
      return no(promoMessage(result, PLAN_CONFIG[plan].label));
    }
    paymentId = row.payment_id; amount = row.amount_pkr;
  } else {
    const { data, error } = await db.from("payments").insert({
      student_id: v.id, plan, amount_pkr: amount, method, transaction_id: txn, screenshot_r2_key: key,
    }).select("id").single();
    if (error || !data) {
      await r2Delete(key).catch(() => null);
      return no(error?.code === "23505" ? promoMessage("duplicate_txn", "") : "Could not save your payment. Please try again.");
    }
    paymentId = data.id;
  }
  await audit(v.id, "payment.submitted", "payments", paymentId!, { plan, method, amount_pkr: amount, ...(code ? { promo_code: code } : {}) });
  redirect("/plans?submitted=1");
}

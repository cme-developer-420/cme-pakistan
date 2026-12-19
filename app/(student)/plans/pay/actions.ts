"use server";

import { redirect } from "next/navigation";
import { allowRate, requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { storeImage } from "@/lib/admin/images";
import { audit } from "@/lib/audit";
import { PLAN_CONFIG } from "@/lib/plans";

const back = (plan: string, error: string) => redirect(`/plans/pay?plan=${plan}&error=${encodeURIComponent(error)}`);

/** Student submits screenshot + transaction ID. The plan is NOT activated here — an admin verifies first. */
export async function submitPayment(fd: FormData) {
  const v = await requireViewer();
  const plan = fd.get("plan") === "yearly" ? "yearly" : "monthly";
  const method = String(fd.get("method"));
  const txn = String(fd.get("transaction_id") ?? "").trim();
  const file = fd.get("screenshot");
  if (method !== "bank" && method !== "easypaisa") back(plan, "Choose how you paid.");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{3,63}$/.test(txn)) back(plan, "Enter the transaction ID exactly as shown on your receipt (4–64 letters/numbers).");
  if (!(file instanceof File) || file.size === 0) back(plan, "Add a screenshot of the payment.");
  if (!(await allowRate("payment", v.id))) back(plan, "Too many payment submissions. Please try again in an hour.");
  const db = createAdminClient();
  const { data: settings } = await db.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details"]);
  const details = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value.trim()]));
  if (!details[`${method}_details`]) back(plan, "That payment method is not available yet.");
  const { count: pending } = await db.from("payments").select("id", { count: "exact", head: true }).eq("student_id", v.id).eq("status", "pending");
  if (pending) back(plan, "You already have a payment waiting for verification. The team will check it soon.");
  if (!r2Configured()) back(plan, "Uploads are not available right now. Please try again later.");

  let key: string;
  try { key = await storeImage(file as File, `payments/${v.id}`, 1600); }
  catch (e) { return back(plan, (e as Error).message); }
  const { data, error } = await db.from("payments").insert({
    student_id: v.id, plan, amount_pkr: PLAN_CONFIG[plan].pricePkr, method, transaction_id: txn, screenshot_r2_key: key,
  }).select("id").single();
  if (error || !data) {
    await r2Delete(key).catch(() => null); // never leave an orphaned upload
    return back(plan, error?.code === "23505" ? "This transaction ID has already been submitted. If this is a mistake, please talk to a real person." : "Could not save your payment. Please try again.");
  }
  await audit(v.id, "payment.submitted", "payments", data.id, { plan, method });
  redirect("/plans?submitted=1");
}

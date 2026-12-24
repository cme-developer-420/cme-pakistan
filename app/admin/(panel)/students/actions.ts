"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { isMissingFn, normalizePromo, REJECT_REASONS } from "@/lib/plans";

const OPS = ["operations", "superadmin"] as const;

async function guardStudent(id: string) {
  const { data } = await createAdminClient().from("profiles").select("id, role").eq("id", id).single();
  return data && data.role === "student" ? data : null; // team accounts are managed in Settings
}

export async function resetDevices(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id"));
  if (!(await guardStudent(id))) return;
  await createAdminClient().from("devices").update({ revoked_at: new Date().toISOString() }).eq("student_id", id).is("revoked_at", null);
  await audit(me.id, "student.devices_reset", "profiles", id);
  revalidatePath(`/admin/students/${id}`);
}

export async function setSuspended(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id")), suspend = fd.get("suspend") === "1";
  if (!(await guardStudent(id))) return;
  await createAdminClient().from("profiles").update({ account_status: suspend ? "suspended" : "active" }).eq("id", id);
  await audit(me.id, suspend ? "student.suspended" : "student.reactivated", "profiles", id);
  revalidatePath(`/admin/students/${id}`);
}

/** Manual grant/extend (offline payment, disputes). Reason is required and logged. */
export async function grantPlan(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id")), plan = String(fd.get("plan"));
  const days = parseInt(String(fd.get("days")), 10), reason = String(fd.get("reason") ?? "").trim().slice(0, 300);
  if (!(await guardStudent(id))) return;
  if (!["monthly", "yearly"].includes(plan) || !(days >= 1 && days <= 800) || !reason)
    redirect(`/admin/students/${id}?error=${encodeURIComponent("Choose a plan, a number of days (1–800) and write the reason.")}`);
  const db = createAdminClient();
  const { data: active } = await db.from("subscriptions").select("ends_at").eq("student_id", id).eq("status", "active").gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1);
  const start = active?.[0] ? new Date(active[0].ends_at) : new Date(); // extend from the current end
  await db.from("subscriptions").insert({
    student_id: id, plan, starts_at: new Date().toISOString(), ends_at: new Date(start.getTime() + days * 864e5).toISOString(), granted_by: me.id, reason,
  });
  redirect(`/admin/students/${id}?granted=1`);
}

export async function addSupportNote(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id")), note = String(fd.get("note") ?? "").trim().slice(0, 1000);
  if (!note || !(await guardStudent(id))) return;
  await createAdminClient().from("support_notes").insert({ student_id: id, author_id: me.id, note });
  revalidatePath(`/admin/students/${id}`);
}

export async function resolveReport(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id")), status = fd.get("status") === "not_an_error" ? "not_an_error" : "done";
  await createAdminClient().from("content_reports").update({ status, handled_by: me.id }).eq("id", id);
  await audit(me.id, "report.resolved", "content_reports", id, { status });
  revalidatePath("/admin/students");
}

async function retentionDays() {
  const { data } = await createAdminClient().from("site_settings").select("value").eq("key", "payment_screenshot_retention_days").maybeSingle();
  const n = parseInt(data?.value ?? "", 10);
  return Number.isFinite(n) && n >= 0 && n <= 365 ? n : 30; // default 30 days (to-confirm)
}
const DECISION: Record<string, string> = {
  not_found: "That payment no longer exists.", already_verified: "This payment was already verified — it cannot activate twice.",
  already_rejected: "This payment was already rejected.", reason_required: "Choose the reason the student will see.",
};

/** One-click verify: activates the plan in the same database transaction (verify_payment). */
export async function verifyPayment(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id"));
  if (fd.get("checked") !== "1") redirect(`/admin/students/payments/${id}?error=${encodeURIComponent("Tick that you checked the amount and transaction ID in the receiving account.")}`);
  const { data, error } = await createAdminClient().rpc("verify_payment", { p_payment: id, p_admin: me.id, p_retention_days: await retentionDays() });
  if (error || data !== "ok") redirect(`/admin/students/payments/${id}?error=${encodeURIComponent(DECISION[data as string] ?? "Could not verify. Nothing was changed.")}`);
  revalidatePath("/admin/students"); revalidatePath("/admin");
  redirect("/admin/students?tab=payments&done=verified");
}

export async function rejectPayment(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id")), reason = REJECT_REASONS.find((r) => r === fd.get("reason")) ?? ""; // only a prepared sentence reaches the student
  const { data, error } = await createAdminClient().rpc("reject_payment", { p_payment: id, p_admin: me.id, p_reason: reason, p_retention_days: await retentionDays() });
  if (error || data !== "ok") redirect(`/admin/students/payments/${id}?error=${encodeURIComponent(DECISION[data as string] ?? "Could not reject. Nothing was changed.")}`);
  revalidatePath("/admin/students"); revalidatePath("/admin");
  redirect("/admin/students?tab=payments&done=rejected");
}

const promoBack = (q: string): never => redirect(`/admin/students?tab=promo&${q}`);

/** New promo code. Discount 0–100%, plan(s), total uses, last valid day (Pakistan time). */
export async function createPromo(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const code = normalizePromo(fd.get("code"));
  const discount = Number(fd.get("discount")), maxUses = Number(fd.get("max_uses"));
  const appliesTo = String(fd.get("applies_to"));
  const until = String(fd.get("expires") ?? "");
  const err = (m: string) => promoBack(`error=${encodeURIComponent(m)}`);
  if (!code) err("Code: 3–32 letters, numbers, - or _ (no spaces).");
  if (!Number.isInteger(discount) || discount < 0 || discount > 100) err("Discount must be a whole number from 0 to 100.");
  if (!["monthly", "yearly", "both"].includes(appliesTo)) err("Choose which plan the code is for.");
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100000) err("Maximum uses must be a whole number from 1 to 100,000.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) err("Choose the last day the code works.");
  const expiresAt = new Date(`${until}T23:59:59+05:00`); // end of that day, Pakistan time
  if (!(expiresAt.getTime() > Date.now())) err("The last day must be today or later.");
  const { data, error } = await createAdminClient().from("promo_codes")
    .insert({ code, discount_percent: discount, applies_to: appliesTo, max_uses: maxUses, expires_at: expiresAt.toISOString(), created_by: me.id }).select("id").single();
  if (error || !data) err(error?.code === "23505" ? `The code ${code} already exists.` : isMissingFn(error) ? "Promo codes need database update 0019 first." : "Could not save the code. Nothing was changed.");
  await audit(me.id, "promo.created", "promo_codes", data!.id, { code, discount_percent: discount, applies_to: appliesTo, max_uses: maxUses, expires_at: expiresAt.toISOString() });
  revalidatePath("/admin/students");
  promoBack(`done=${encodeURIComponent(`Promo code ${code} created.`)}`);
}

/** Disable (stops new redemptions at once) or enable again. Past redemptions are kept. */
export async function setPromoDisabled(fd: FormData) {
  const me = await requireAdmin([...OPS]);
  const id = String(fd.get("id")), disable = fd.get("disable") === "1";
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const { data } = await createAdminClient().from("promo_codes").update({ disabled_at: disable ? new Date().toISOString() : null }).eq("id", id).select("code").maybeSingle();
  if (!data) promoBack(`error=${encodeURIComponent("That code no longer exists.")}`);
  await audit(me.id, disable ? "promo.disabled" : "promo.enabled", "promo_codes", id, { code: data!.code });
  revalidatePath("/admin/students");
  promoBack(`done=${encodeURIComponent(`Promo code ${data!.code} ${disable ? "disabled" : "enabled"}.`)}`);
}

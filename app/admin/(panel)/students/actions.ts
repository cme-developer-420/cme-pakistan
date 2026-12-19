"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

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
  already_rejected: "This payment was already rejected.", reason_required: "Write the reason the student will see.",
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
  const id = String(fd.get("id")), reason = String(fd.get("reason") ?? "").trim().slice(0, 300);
  const { data, error } = await createAdminClient().rpc("reject_payment", { p_payment: id, p_admin: me.id, p_reason: reason, p_retention_days: await retentionDays() });
  if (error || data !== "ok") redirect(`/admin/students/payments/${id}?error=${encodeURIComponent(DECISION[data as string] ?? "Could not reject. Nothing was changed.")}`);
  revalidatePath("/admin/students"); revalidatePath("/admin");
  redirect("/admin/students?tab=payments&done=rejected");
}

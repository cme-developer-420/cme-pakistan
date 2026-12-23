"use server";

import { revalidatePath } from "next/cache";
import { whatsAppUrl } from "@/lib/auth/validate";
import type { FormMsg } from "@/components/Form";
import { codeProblem, requireAdmin, ROLE_NAME, type AdminRole } from "@/lib/auth/admin";
import { forgetCodes } from "@/lib/auth/device";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

const KEYS = ["contact_number", "contact_hours", "contact_reply", "bank_details", "easypaisa_details", "flashcard_new_per_day"] as const;
const UUID = /^[0-9a-f-]{36}$/;

/** Contact, payment and flashcard settings. Superadmin only, always with a code typed now. */
export async function saveSettings(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const me = await requireAdmin(["superadmin"]);
  const rows = KEYS.filter((k) => fd.has(k)).map((k) => ({ key: k, value: String(fd.get(k) ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 1000), updated_by: me.id, updated_at: new Date().toISOString() }));
  const val = (k: string) => rows.find((r) => r.key === k)?.value;
  if (val("contact_number") && !whatsAppUrl(val("contact_number"))) return { error: "That is not a WhatsApp number. Type it with its country code, for example +92 300 1234567." };
  if (val("flashcard_new_per_day") && !/^[1-9]\d{0,2}$/.test(val("flashcard_new_per_day")!)) return { error: "New flashcards a day must be a whole number from 1 to 999." };
  const wrong = await codeProblem(me, fd.get("code"));
  if (wrong) return { error: wrong };
  const { error } = await createAdminClient().from("site_settings").upsert(rows, { onConflict: "key" });
  if (error) return { error: "Could not save. Nothing was changed." };
  // student screens that show these details read them on every request; refresh any cached copies too
  for (const path of ["/admin/settings", "/contact", "/plans", "/plans/pay"]) revalidatePath(path);
  return { ok: "Saved. Students see it now." };
}

/** Gives, changes or takes away a team role. Superadmin only, always with a code typed now. By email for a new person, by id for a member. */
export async function setRole(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const me = await requireAdmin(["superadmin"]);
  const role = String(fd.get("role") ?? ""), email = String(fd.get("email") ?? "").trim().toLowerCase();
  let id = String(fd.get("id") ?? "");
  if (role !== "student" && !(role in ROLE_NAME)) return { error: "Choose a role." };
  const db = createAdminClient();
  if (!UUID.test(id)) {
    if (!email) return { error: "Type the email of the account." };
    const { data } = await db.rpc("admin_students", { p_plan: null, p_q: email, p_limit: 50, p_offset: 0 });
    id = ((data ?? []) as { id: string; email: string }[]).find((x) => x.email.toLowerCase() === email)?.id ?? "";
    if (!id) return { error: "No account outside the team has this email. The person signs up on the website first." };
  }
  if (id === me.id) return { error: "You cannot change your own role. Another superadmin can." };
  const { data: who } = await db.from("profiles").select("display_name, role, account_status").eq("id", id).maybeSingle();
  if (!who || who.account_status !== "active") return { error: "This account is closed." };
  if (who.role === role) return { error: `${who.display_name} already has this role.` };
  const wrong = await codeProblem(me, fd.get("code"));
  if (wrong) return { error: wrong };
  const { error } = await db.from("profiles").update({ role }).eq("id", id); // the database forgets remembered devices with it
  if (error) return { error: "Could not save. Nothing was changed." };
  await audit(me.id, "team.role_changed", "profiles", id, { from: who.role, role });
  revalidatePath("/admin/settings");
  return { ok: role === "student" ? `${who.display_name} is no longer in the team.` : `${who.display_name} is now ${ROLE_NAME[role as AdminRole]}.` };
}

/** All devices of this member ask for the code again. */
export async function forgetDevices(fd: FormData) {
  const me = await requireAdmin(["superadmin"]), id = String(fd.get("id"));
  if (!UUID.test(id)) return;
  await forgetCodes(id);
  await audit(me.id, "team.devices_forgotten", "profiles", id);
  revalidatePath("/admin/settings");
}

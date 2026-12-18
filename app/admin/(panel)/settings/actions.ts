"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

const KEYS = ["contact_number", "bank_details", "easypaisa_details"] as const;

export async function saveSettings(fd: FormData) {
  const me = await requireAdmin(["operations", "superadmin"]);
  const db = createAdminClient();
  for (const k of KEYS) {
    const v = String(fd.get(k) ?? "").trim().slice(0, 1000);
    await db.from("site_settings").update({ value: v, updated_by: me.id, updated_at: new Date().toISOString() }).eq("key", k);
  }
  revalidatePath("/admin/settings");
}

export async function setRole(fd: FormData) {
  const me = await requireAdmin(["superadmin"]); // only superadmin changes roles
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const role = String(fd.get("role") ?? "");
  if (!["student", "author", "reviewer", "operations", "superadmin"].includes(role)) return;
  const db = createAdminClient();
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const u = data?.users.find((x) => x.email?.toLowerCase() === email);
  if (!u || u.id === me.id) return; // cannot demote yourself by accident; unknown email ignored
  await db.from("profiles").update({ role }).eq("id", u.id);
  await audit(me.id, "team.role_changed", "profiles", u.id, { role });
  revalidatePath("/admin/settings");
}

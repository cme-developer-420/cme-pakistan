"use server";

import { redirect } from "next/navigation";
import { codeProblem, requireAdmin } from "@/lib/auth/admin";
import { rememberCode } from "@/lib/auth/device";
import { audit } from "@/lib/audit";

/** The extra check after the password. With "Remember this device" this browser is not asked again for 30 days. */
export async function enterCode(_: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  const me = await requireAdmin(undefined, { allowWithoutMfa: true });
  const error = await codeProblem(me, fd.get("code"), String(fd.get("factor") || "") || undefined);
  if (error) return { error };
  if (fd.get("remember") === "on") { await rememberCode(me.id); await audit(me.id, "team.device_remembered", "profiles", me.id); }
  redirect("/admin");
}

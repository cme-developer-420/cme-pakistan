import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { codeRemembered } from "@/lib/auth/device";
import { allowRate, requireViewer, type Viewer } from "@/lib/auth/session";

export type AdminRole = "author" | "reviewer" | "student_review" | "superadmin";
const ADMIN_ROLES: AdminRole[] = ["author", "reviewer", "student_review", "superadmin"];
export const ROLE_NAME: Record<AdminRole, string> = { author: "Author", reviewer: "Reviewer", student_review: "Student Review", superadmin: "Superadmin" };

export type AdminViewer = Viewer & { role: AdminRole };

/**
 * Server-side gate for EVERY /admin page, server action and admin route handler.
 * - not signed in            -> /login
 * - student (or no role)     -> 404 (admin area does not reveal itself)
 * - admin without the authenticator code, neither in this session nor remembered on this device for 30 days
 *                            -> /admin/mfa (unless opts.allowWithoutMfa, used by the MFA page only)
 * - role not in `allowed`    -> 404
 */
export async function requireAdmin(allowed: AdminRole[] = ADMIN_ROLES, opts?: { allowWithoutMfa?: boolean }): Promise<AdminViewer> {
  const viewer = await requireViewer();
  if (viewer.preview) redirect("/"); // the admin panel is left with "Exit preview"
  if (!ADMIN_ROLES.includes(viewer.role as AdminRole)) notFound();
  if (!allowed.includes(viewer.role as AdminRole)) notFound();
  if (!opts?.allowWithoutMfa) {
    const supabase = await createClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel !== "aal2" && !(viewer.hasCode && (await codeRemembered(viewer.id)))) redirect("/admin/mfa");
  }
  return viewer as AdminViewer;
}

/**
 * Checks an authenticator code that was typed just now. Roles, payment and contact details can be changed only with one, also
 * on a remembered device. Returns the message to show, or null when the code is right.
 */
export async function codeProblem(viewer: AdminViewer, typed: unknown, factorId?: string): Promise<string | null> {
  const code = String(typed ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return "Type the 6-digit code your authenticator app shows now.";
  if (!(await allowRate("code", viewer.id))) return "Too many codes were tried. Please wait 10 minutes.";
  const supabase = await createClient();
  const factor = factorId ?? (await supabase.auth.mfa.listFactors()).data?.totp[0]?.id;
  if (!factor) return "No authenticator app is set up on this account.";
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor, code });
  return error ? "That code is not correct. Use the newest code in the app." : null;
}

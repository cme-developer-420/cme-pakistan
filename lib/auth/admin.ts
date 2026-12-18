import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireViewer, type Viewer } from "@/lib/auth/session";

export type AdminRole = "author" | "reviewer" | "operations" | "superadmin";
const ADMIN_ROLES: AdminRole[] = ["author", "reviewer", "operations", "superadmin"];

export type AdminViewer = Viewer & { role: AdminRole };

/**
 * Server-side gate for EVERY /admin page, server action and admin route handler.
 * - not signed in            -> /login
 * - student (or no role)     -> 404 (admin area does not reveal itself)
 * - admin without MFA (aal2) -> /admin/mfa (unless opts.allowWithoutMfa, used by the MFA page only)
 * - role not in `allowed`    -> 404
 */
export async function requireAdmin(allowed: AdminRole[] = ADMIN_ROLES, opts?: { allowWithoutMfa?: boolean }): Promise<AdminViewer> {
  const viewer = await requireViewer();
  if (!ADMIN_ROLES.includes(viewer.role as AdminRole)) notFound();
  if (!allowed.includes(viewer.role as AdminRole)) notFound();
  if (!opts?.allowWithoutMfa) {
    const supabase = await createClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel !== "aal2") redirect("/admin/mfa");
  }
  return viewer as AdminViewer;
}

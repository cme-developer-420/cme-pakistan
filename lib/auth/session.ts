import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { PREVIEW_COOKIE, previewPlan } from "@/lib/auth/preview";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deviceIsActive } from "@/lib/auth/device";
import type { Plan } from "@/lib/plans";

export type Viewer = {
  id: string;
  email: string;
  name: string;
  role: "student" | "author" | "reviewer" | "student_review" | "superadmin";
  plan: Plan;
  year: string;
  hasCode: boolean; // an authenticator app is set up on this account
  preview?: Plan; // a superadmin looking at the website as a student on this plan: nothing may be saved
};

/**
 * Server-side gate for every student page/action/route. Signed out, suspended, or an
 * un-registered/revoked device => signed out and sent to /login. The plan comes from the
 * database (my_plan()), never from the browser. Runs once per request (layout + page share
 * the result); the profile, device and plan checks run in parallel. Every check still
 * passes before anything is returned.
 */
export const requireViewer = cache(async function requireViewer(): Promise<Viewer> {
  const supabase = await createClient();
  // The signed token says who is asking (its signature is checked here), so the four checks can run side by side.
  // The auth server is still asked on every request: a session that was ended there is refused below.
  const { data: token } = await supabase.auth.getClaims(), id = token?.claims.sub;
  if (!id) redirect("/login");
  const [{ data }, { data: profile, error: lookupFailed }, deviceOk, { data: plan }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("display_name, role, account_status, year").eq("id", id).maybeSingle(),
    deviceIsActive(id),
    supabase.rpc("my_plan"),
  ]);
  if (!data.user || data.user.id !== id) redirect("/login");
  // A failed lookup is not a suspended account: refuse this request (app/error.tsx), but keep the student signed in.
  if (lookupFailed) throw new Error("Profile lookup failed");
  if (!profile || profile.account_status !== "active") {
    await supabase.auth.signOut();
    redirect("/login?error=suspended");
  }
  if (!deviceOk) {
    await supabase.auth.signOut({ scope: "local" }); // the device that was replaced, not the one that took its place
    redirect("/login?error=device_signed_out");
  }
  const preview = profile.role === "superadmin" ? previewPlan((await cookies()).get(PREVIEW_COOKIE)?.value, id) : null;
  return {
    ...(preview && { preview }),
    id: data.user.id, email: data.user.email ?? "", name: profile.display_name,
    role: preview ? "student" : profile.role, year: profile.year,
    hasCode: !!data.user.factors?.some((f) => f.factor_type === "totp" && f.status === "verified"),
    plan: (plan === "monthly" || plan === "yearly" ? plan : "free") as Plan,
  };
});

/** Student screens (dashboard, exam, notes panel) are for students: a team account goes to its admin panel instead. */
export async function requireStudent(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.role !== "student") redirect("/admin");
  return viewer;
}

/** Rate limits (defaults, to-confirm after the pilot): max hits per fixed window. */
export const RATE_LIMITS = {
  login: { max: 10, windowSeconds: 900 },   // per email
  signup: { max: 5, windowSeconds: 3600 },  // per client IP
  reset: { max: 3, windowSeconds: 3600 },   // per email, password reset emails
  ai: { max: 8, windowSeconds: 60 },        // per student (burst guard; plan limits apply separately)
  session: { max: 60, windowSeconds: 3600 },// per student, new practice sessions
  payment: { max: 5, windowSeconds: 3600 }, // per student, payment submissions
  code: { max: 10, windowSeconds: 600 },    // per team member, authenticator codes
  promo: { max: 30, windowSeconds: 3600 },  // per student, promo code checks (stops code guessing)
} as const;

/**
 * Counts one hit for `kind:subject` and returns false when over the limit. Fails open (allows)
 * if the database check itself errors, so a DB hiccup never locks every student out; the
 * error is logged on the server.
 */
export async function allowRate(kind: keyof typeof RATE_LIMITS, subject: string): Promise<boolean> {
  const { max, windowSeconds } = RATE_LIMITS[kind];
  const { data, error } = await createAdminClient().rpc("rate_hit", { p_key: `${kind}:${subject}`, p_window_seconds: windowSeconds, p_max: max });
  if (error) { console.error("rate_hit failed", error.message); return true; }
  return data === true;
}

/** Client IP as set by the hosting proxy (Vercel sets x-forwarded-for / x-real-ip). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
}

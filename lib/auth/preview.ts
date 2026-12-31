import type { Plan } from "@/lib/plans";

/** The superadmin's "see the website as a student" mode. The cookie says which plan, and for whom. It only ever takes rights
 *  away: saving is refused (proxy.ts) and the database reads as that plan (0027), so it needs no signature. */
export const PREVIEW_COOKIE = "cme_preview";
export const PREVIEW_PLANS: Plan[] = ["free", "monthly", "yearly"];
export function previewPlan(cookie: string | undefined, userId?: string): Plan | null {
  const [plan, id] = (cookie ?? "").split(".");
  return PREVIEW_PLANS.includes(plan as Plan) && (!userId || id === userId) ? (plan as Plan) : null;
}

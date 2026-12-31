import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/admin";
import { PREVIEW_COOKIE, previewPlan } from "@/lib/auth/preview";

/** Turns the preview on, for a superadmin only. */
export async function POST(req: NextRequest) {
  const me = await requireAdmin(["superadmin"]);
  const plan = previewPlan(`${String((await req.formData()).get("plan"))}.${me.id}`);
  const res = NextResponse.redirect(new URL(plan ? "/" : "/admin", req.url), 303);
  if (plan) {
    res.cookies.set(PREVIEW_COOKIE, `${plan}.${me.id}`, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/", maxAge: 3600 });
    await audit(me.id, "team.preview_started", "profiles", me.id, { plan });
  }
  return res;
}

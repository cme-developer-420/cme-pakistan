import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Password-reset link from the email → recovery session → /reset-password. Accepts both Supabase link styles
 *  (?token_hash=…&type=recovery and ?code=…). Nothing else signs in through here. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const supabase = await createClient();
  const token = p.get("token_hash"), code = p.get("code");
  const { data, error } = token && p.get("type") === "recovery" ? await supabase.auth.verifyOtp({ type: "recovery", token_hash: token })
    : code ? await supabase.auth.exchangeCodeForSession(code)
    : { data: { user: null }, error: true };
  const to = req.nextUrl.clone();
  if (error || !data.user) { to.pathname = "/forgot-password"; to.search = "?error=expired"; return NextResponse.redirect(to); }
  to.pathname = "/reset-password"; to.search = "";
  const res = NextResponse.redirect(to);
  res.cookies.set("cme_reset", data.user.id, { httpOnly: true, secure: req.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: 900 });
  return res;
}

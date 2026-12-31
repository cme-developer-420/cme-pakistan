import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_COOKIE } from "@/lib/auth/preview";

/** Leaves the preview. A plain link, because nothing may be sent while previewing. */
export function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/admin", req.url), 303);
  res.cookies.delete(PREVIEW_COOKIE);
  return res;
}

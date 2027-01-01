import { NextResponse, type NextRequest } from "next/server";
import { requireViewer } from "@/lib/auth/session";
import { createSession, idsForStart } from "@/lib/student/start";

export const dynamic = "force-dynamic";

/** Starts a QBank session. Questions come only from what the student's plan lets them read (RLS). */
export async function GET(req: NextRequest) {
  const v = await requireViewer();
  if (v.preview) { const to = req.nextUrl.clone(); to.pathname = "/preview/session"; return NextResponse.redirect(to); } // looked at, never started: starting a session saves one
  const p = req.nextUrl.searchParams;
  const mode = p.get("mode") === "practice" ? "practice" : "tutor";
  const ids = await idsForStart(p, v.id);
  const sid = await createSession(v.id, { ids, mode, area: "qbank", config: Object.fromEntries(p) });
  const to = req.nextUrl.clone(); to.search = "";
  to.pathname = sid ? `/session/${sid}` : "/qbank";
  if (!sid) to.search = "?empty=1";
  return NextResponse.redirect(to);
}

import { NextResponse, type NextRequest } from "next/server";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createSession, studentPools } from "@/lib/student/start";

export const dynamic = "force-dynamic";

/** Wrong-only retry: a new session made of the questions the student last got wrong. */
export async function GET(req: NextRequest) {
  const v = await requireViewer();
  if (v.preview) return NextResponse.redirect(new URL("/qbank/review", req.url)); // starting a session saves one
  const mode = req.nextUrl.searchParams.get("mode") === "practice" ? "practice" : "tutor";
  const wrong = [...(await studentPools(v.id)).wrong];
  const { data } = wrong.length ? await (await createClient()).from("mcqs").select("id").in("id", wrong.slice(0, 500)) : { data: [] };
  const sid = await createSession(v.id, { ids: (data ?? []).map((d) => d.id), mode, area: "qbank", config: { retry: "wrong" } });
  const to = req.nextUrl.clone(); to.search = ""; to.pathname = sid ? `/session/${sid}` : "/qbank/review";
  return NextResponse.redirect(to);
}

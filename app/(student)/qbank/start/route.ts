import { NextResponse, type NextRequest } from "next/server";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createSession, mcqIdsForTopics, studentPools, topicsInScope } from "@/lib/student/start";

export const dynamic = "force-dynamic";

/** Starts a QBank session. Questions come only from what the student's plan lets them read (RLS). */
export async function GET(req: NextRequest) {
  const v = await requireViewer();
  if (v.preview) return NextResponse.redirect(new URL("/qbank", req.url)); // starting a session saves one
  const p = req.nextUrl.searchParams;
  const mode = p.get("mode") === "practice" ? "practice" : "tutor";
  const id = (k: string) => { const x = p.get(k); return x && /^[0-9a-f-]{36}$/.test(x) ? x : undefined; };
  let ids: string[] = [];
  if (id("mcq")) {
    const { data } = await (await createClient()).from("mcqs").select("id, topic_id").eq("id", id("mcq")!).maybeSingle();
    ids = data && (await topicsInScope({ topic: data.topic_id })).length ? [data.id] : [];
  } else {
    ids = await mcqIdsForTopics(await topicsInScope({ topic: id("topic"), subject: id("subject"), module: id("module"), block: id("block") }));
    if (p.get("pool") === "wrong") { const pools = await studentPools(v.id); ids = ids.filter((x) => pools.wrong.has(x)); }
  }
  const sid = await createSession(v.id, { ids, mode, area: "qbank", config: Object.fromEntries(p) });
  const to = req.nextUrl.clone(); to.search = "";
  to.pathname = sid ? `/session/${sid}` : "/qbank";
  if (!sid) to.search = "?empty=1";
  return NextResponse.redirect(to);
}

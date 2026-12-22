import { NextResponse, type NextRequest } from "next/server";
import { requireStudent } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** "Tutor Mode" in the sidebar: back into the last Tutor session that is still open, else to the bank to start one. */
export async function GET(req: NextRequest) {
  const v = await requireStudent();
  const { data } = await (await createClient()).from("quiz_sessions").select("id").eq("student_id", v.id).eq("mode", "tutor").is("finished_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle();
  const to = req.nextUrl.clone(); to.search = ""; to.pathname = data ? `/session/${data.id}` : "/qbank";
  return NextResponse.redirect(to);
}

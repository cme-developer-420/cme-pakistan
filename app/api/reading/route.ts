import { NextResponse, type NextRequest } from "next/server";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Keeps where a student stopped in a note. A route, not an action: the browser may still send it while the page is being closed. */
export async function POST(req: NextRequest) {
  const v = await requireViewer(), b = (await req.json().catch(() => null)) as { note?: unknown; page?: unknown; part?: unknown } | null;
  const note = String(b?.note ?? ""), page = Number(b?.page), part = Number(b?.part), answer = (status: number) => new NextResponse(null, { status });
  if (!/^[0-9a-f-]{36}$/.test(note) || !Number.isInteger(page) || page < 1 || page > 5000 || !(part >= 0 && part <= 1)) return answer(400);
  const { data: open } = await (await createClient()).from("notes").select("id").eq("id", note).maybeSingle(); // RLS: only a note this plan may open
  if (!open) return answer(404);
  const at = new Date().toISOString();
  const { error } = await createAdminClient().from("note_positions").upsert({ student_id: v.id, note_id: note, page, part, updated_at: at }, { onConflict: "student_id,note_id" });
  return error ? answer(503) : new NextResponse(null, { status: 204, headers: { "x-saved-at": at } }); // the viewer tells an older place from a newer one by it
}

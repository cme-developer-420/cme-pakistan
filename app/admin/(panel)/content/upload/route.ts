import { NextResponse, type NextRequest } from "next/server";
import { savePart } from "@/lib/admin/parts";
import { requireAdmin } from "@/lib/auth/admin";
import { r2Configured } from "@/lib/r2";

/** One part of a big file. It counts for nothing until the form that names it is sent and checked. */
export async function POST(req: NextRequest) {
  const me = await requireAdmin(["author", "superadmin"]);
  if (!r2Configured()) return new NextResponse(null, { status: 503 });
  const q = req.nextUrl.searchParams, ok = await savePart(me.id, q.get("id") ?? "", Number(q.get("n") ?? -1), new Uint8Array(await req.arrayBuffer()));
  return new NextResponse(null, { status: ok ? 204 : 400 });
}

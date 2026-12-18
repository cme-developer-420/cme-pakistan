import { NextResponse } from "next/server";
import { runCleanup } from "@/lib/admin/cleanup";

export const dynamic = "force-dynamic";

/** Called by Vercel Cron (sends `Authorization: Bearer $CRON_SECRET`). No secret configured = disabled. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  return NextResponse.json(await runCleanup());
}

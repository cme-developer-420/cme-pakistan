import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

type Row = { display_name: string; email: string; whatsapp: string; college: string; university: string; year: string; plan: string; plan_starts_at: string | null; plan_ends_at: string | null; account_status: string; created_at: string };
const day = (t: string | null) => (t ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(t)) : "");
// Quote every cell; a leading = + - @ would run as a formula in Excel, so it is neutralised.
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;

/** CSV of the student list with the same plan filter / search as the Students page (operations + superadmin). */
export async function GET(req: Request) {
  const me = await requireAdmin(["operations", "superadmin"]);
  const sp = new URL(req.url).searchParams;
  const plan = ["free", "monthly", "yearly"].includes(sp.get("plan") ?? "") ? sp.get("plan")! : null;
  const q = (sp.get("q") ?? "").trim().replace(/[%_,()]/g, " ").slice(0, 80) || null;
  const { data, error } = await createAdminClient().rpc("admin_students", { p_plan: plan, p_q: q, p_limit: 5000, p_offset: 0 });
  if (error) return new Response("Could not export the student list (database update 0019 may be missing).", { status: 500 });
  const head = ["Name", "Email", "WhatsApp", "College", "University", "Year", "Plan", "Plan start", "Plan end", "Account", "Joined"];
  const lines = ((data ?? []) as Row[]).map((r) => [r.display_name, r.email, r.whatsapp, r.college, r.university, r.year, r.plan, day(r.plan_starts_at), day(r.plan_ends_at), r.account_status, day(r.created_at)].map((v) => cell(v ?? "")).join(","));
  await audit(me.id, "students.exported", "profiles", plan ?? "all", { rows: lines.length, q });
  const name = `cme-students-${plan ?? "all"}-${day(new Date().toISOString())}.csv`;
  return new Response("\uFEFF" + [head.map(cell).join(","), ...lines].join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
  });
}

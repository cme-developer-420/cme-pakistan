import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveReport } from "./actions";

const PAGE = 25;

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string; page?: string }> }) {
  await requireAdmin(["operations", "superadmin"]);
  const sp = await searchParams;
  const db = createAdminClient();
  const tab = sp.tab === "reports" ? "reports" : "list";
  const tabs = (
    <nav className="tabs" aria-label="Students sections">
      <Link href="/admin/students" aria-current={tab === "list" ? "page" : undefined}>Students</Link>
      <Link href="/admin/students?tab=reports" aria-current={tab === "reports" ? "page" : undefined}>Student reports</Link>
    </nav>
  );
  if (tab === "reports") {
    const { data } = await db.from("content_reports").select("id, public_id, reason, status, created_at, mcq_id").order("created_at", { ascending: false }).limit(100);
    return (<><div className="page-head"><h1>Students</h1></div>{tabs}
      <div className="card table-wrap"><table className="t"><thead><tr><th>Question</th><th>What the student said</th><th>Status</th><th /></tr></thead><tbody>
        {data?.map((r) => (
          <tr key={r.id}><td>{r.mcq_id ? <Link href={`/admin/content/mcqs/${r.mcq_id}`}><b>{r.public_id}</b></Link> : r.public_id}</td><td>{r.reason}</td><td>{r.status.replaceAll("_", " ")}</td>
            <td>{r.status === "open" && <div className="inline-form">
              <form action={resolveReport}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="done" /><button className="btn-ghost">Done</button></form>
              <form action={resolveReport}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="not_an_error" /><button className="btn-ghost">Not an error</button></form></div>}</td></tr>
        ))}{!data?.length && <tr><td colSpan={4} className="muted">No reports.</td></tr>}
      </tbody></table></div></>);
  }
  const q = (sp.q ?? "").trim().replace(/[%,()]/g, " ").slice(0, 80);
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  let query = db.from("profiles").select("id, display_name, whatsapp, college, university, year, account_status, created_at", { count: "exact" }).eq("role", "student");
  if (q) query = query.or(`display_name.ilike.%${q}%,college.ilike.%${q}%,university.ilike.%${q}%,whatsapp.ilike.%${q}%`);
  const { data, count } = await query.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const ids = (data ?? []).map((d) => d.id);
  const { data: subs } = ids.length ? await db.from("subscriptions").select("student_id, plan, ends_at").in("student_id", ids).eq("status", "active").gt("ends_at", new Date().toISOString()) : { data: [] };
  const plan = new Map((subs ?? []).map((s) => [s.student_id, s]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  return (
    <>
      <div className="page-head"><h1>Students</h1></div>{tabs}
      <form className="inline-form" role="search" style={{ marginBottom: 12 }}>
        <input name="q" defaultValue={q} placeholder="Name, college, university or WhatsApp" aria-label="Search students" style={{ minHeight: 44, minWidth: 280, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 10 }} />
        <button className="btn-ghost">Search</button>
      </form>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Name</th><th>College / University</th><th>Year</th><th>WhatsApp</th><th>Plan</th><th>Status</th></tr></thead><tbody>
        {data?.map((s) => (
          <tr key={s.id}><td><Link href={`/admin/students/${s.id}`}><b>{s.display_name}</b></Link></td><td>{s.college}<br /><span className="muted">{s.university}</span></td><td>{s.year}</td><td>{s.whatsapp}</td>
            <td>{plan.get(s.id) ? `${plan.get(s.id)!.plan} until ${new Date(plan.get(s.id)!.ends_at).toLocaleDateString("en-GB")}` : "free"}</td><td>{s.account_status}</td></tr>
        ))}{!data?.length && <tr><td colSpan={6} className="muted">No students found.</td></tr>}
      </tbody></table></div>
      <div className="inline-form" style={{ marginTop: 12 }}>{page > 1 && <Link className="btn-ghost" href={`/admin/students?q=${encodeURIComponent(q)}&page=${page - 1}`}>Previous</Link>}<span>Page {page} of {pages}</span>{page < pages && <Link className="btn-ghost" href={`/admin/students?q=${encodeURIComponent(q)}&page=${page + 1}`}>Next</Link>}</div>
    </>
  );
}

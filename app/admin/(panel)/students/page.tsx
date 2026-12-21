import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPromo, resolveReport, setPromoDisabled } from "./actions";
import { isMissingFn } from "@/lib/plans";
import { nowMs } from "@/lib/time";

const PAGE = 25;
const PLAN_FILTER = [["", "All"], ["free", "Free"], ["monthly", "Monthly"], ["yearly", "Yearly"]] as const;
const pktDay = (t: string | null) => (t ? new Date(t).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi" }) : "—");
const PLAN_FOR = { monthly: "Monthly", yearly: "Yearly", both: "Monthly + Yearly" } as Record<string, string>;
type StudentRow = { id: string; display_name: string; email: string; whatsapp: string; college: string; university: string; year: string; account_status: string; created_at: string; plan: string; plan_starts_at: string | null; plan_ends_at: string | null; total: number };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string; page?: string; done?: string; plan?: string; error?: string }> }) {
  await requireAdmin(["operations", "superadmin"]);
  const sp = await searchParams;
  const db = createAdminClient();
  const tab = sp.tab === "reports" ? "reports" : sp.tab === "payments" ? "payments" : sp.tab === "promo" ? "promo" : "list";
  const tabs = (
    <nav className="tabs" aria-label="Students sections">
      <Link href="/admin/students?tab=payments" aria-current={tab === "payments" ? "page" : undefined}>Payments to check</Link>
      <Link href="/admin/students" aria-current={tab === "list" ? "page" : undefined}>Students</Link>
      <Link href="/admin/students?tab=promo" aria-current={tab === "promo" ? "page" : undefined}>Promo codes</Link>
      <Link href="/admin/students?tab=reports" aria-current={tab === "reports" ? "page" : undefined}>Student reports</Link>
    </nav>
  );
  if (tab === "payments") {
    const [{ data: waiting }, { data: decided }] = await Promise.all([
      db.from("payments").select("id, plan, amount_pkr, method, transaction_id, created_at, profiles!payments_student_id_fkey(display_name, whatsapp)").eq("status", "pending").order("created_at").limit(100),
      db.from("payments").select("id, plan, amount_pkr, status, transaction_id, verified_at, profiles!payments_student_id_fkey(display_name), verifier:profiles!payments_verified_by_fkey(display_name)").neq("status", "pending").order("verified_at", { ascending: false }).limit(20),
    ]);
    const payIds = [...(waiting ?? []), ...(decided ?? [])].map((x) => x.id);
    const { data: promos } = payIds.length ? await db.from("promo_redemptions").select("payment_id, code, discount_percent").in("payment_id", payIds) : { data: [] };
    const promoOf = new Map((promos ?? []).map((r) => [r.payment_id, `${r.code} · ${r.discount_percent}% off`]));
    type P = { display_name: string; whatsapp?: string } | null;
    return (<><div className="page-head"><h1>Students</h1></div>{tabs}
      {sp.done && <p className="notice ok" role="status">{sp.done === "verified" ? "Payment verified — the plan is active." : "Payment rejected — the student will see your reason."}</p>}
      <h2 style={{ fontSize: 20, margin: "8px 0 10px" }}>Waiting ({waiting?.length ?? 0})</h2>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Student</th><th>Plan</th><th>Amount</th><th>Method</th><th>Transaction ID</th><th>Sent</th><th /></tr></thead><tbody>
        {waiting?.map((p) => { const s = p.profiles as unknown as P; return (
          <tr key={p.id}><td><b>{s?.display_name}</b><br /><span className="muted">{s?.whatsapp}</span></td><td>{p.plan}</td><td>Rs {p.amount_pkr.toLocaleString("en-US")}{promoOf.get(p.id) && <><br /><span className="muted small">{promoOf.get(p.id)}</span></>}</td><td>{p.method === "bank" ? "Bank" : "Easypaisa"}</td>
            <td><code>{p.transaction_id}</code></td><td>{new Date(p.created_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi" })}</td><td><Link className="btn-ghost" href={`/admin/students/payments/${p.id}`}>Open</Link></td></tr>); })}
        {!waiting?.length && <tr><td colSpan={7} className="muted">No payments waiting.</td></tr>}
      </tbody></table></div>
      <h2 style={{ fontSize: 20, margin: "22px 0 10px" }}>Recently decided</h2>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Student</th><th>Plan</th><th>Transaction ID</th><th>Decision</th><th>By</th><th>When</th></tr></thead><tbody>
        {decided?.map((p) => (
          <tr key={p.id}><td>{(p.profiles as unknown as P)?.display_name}</td><td>{p.plan} · Rs {p.amount_pkr.toLocaleString("en-US")}{promoOf.get(p.id) && <><br /><span className="muted small">{promoOf.get(p.id)}</span></>}</td><td><code>{p.transaction_id}</code></td>
            <td>{p.status}</td><td>{(p.verifier as unknown as P)?.display_name}</td><td>{p.verified_at ? new Date(p.verified_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi" }) : ""}</td></tr>))}
        {!decided?.length && <tr><td colSpan={6} className="muted">Nothing yet.</td></tr>}
      </tbody></table></div></>);
  }
  if (tab === "promo") {
    const [{ data: codes, error: codesErr }, { data: used }] = await Promise.all([
      db.from("promo_codes").select("id, code, discount_percent, applies_to, max_uses, used_count, expires_at, disabled_at, created_at").order("created_at", { ascending: false }).limit(200),
      db.from("promo_redemptions").select("id, code, discount_percent, plan, amount_pkr, status, created_at, student_id, profiles!promo_redemptions_student_id_fkey(display_name, whatsapp)").order("created_at", { ascending: false }).limit(100),
    ]);
    const now = nowMs();
    const state = (c: NonNullable<typeof codes>[number]) => c.disabled_at ? "Disabled" : new Date(c.expires_at).getTime() <= now ? "Expired" : c.used_count >= c.max_uses ? "Fully used" : "Active";
    const field = { minHeight: 44, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 10 } as const;
    return (<><div className="page-head"><h1>Students</h1></div>{tabs}
      {sp.done && <p className="notice ok" role="status">{sp.done}</p>}{sp.error && <p className="error" role="alert">{sp.error}</p>}
      {isMissingFn(codesErr) && <p className="notice" role="alert">Promo codes need the database update <code>supabase/migrations/0019_promo_codes_student_list.sql</code>. Run it in the Supabase SQL editor first.</p>}
      <form action={createPromo} className="card form" style={{ maxWidth: 760 }}>
        <h2 style={{ fontSize: 20 }}>New promo code</h2>
        <div className="field-row">
          <label>Code<input name="code" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]{3,32}" autoComplete="off" placeholder="e.g. KMU2027" style={{ textTransform: "uppercase" }} /></label>
          <label>Discount (%)<input name="discount" type="number" required min={0} max={100} step={1} defaultValue={20} style={field} /></label>
        </div>
        <div className="field-row">
          <label>For which plan<select name="applies_to" defaultValue="both"><option value="both">Monthly and Yearly</option><option value="monthly">Monthly only</option><option value="yearly">Yearly only</option></select></label>
          <label>Maximum total uses<input name="max_uses" type="number" required min={1} max={100000} step={1} defaultValue={50} style={field} /></label>
          <label>Last day it works<input name="expires" type="date" required style={field} /></label>
        </div>
        <p className="muted small" style={{ margin: 0 }}>100% gives the plan at once with no payment. Each student can use a code once. The code stops at the maximum uses, after the last day, or when you disable it.</p>
        <button className="btn-primary">Create code</button>
      </form>
      <h2 style={{ fontSize: 20, margin: "22px 0 10px" }}>Codes</h2>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Code</th><th>Discount</th><th>Plan</th><th>Used</th><th>Last day</th><th>Status</th><th /></tr></thead><tbody>
        {codes?.map((c) => (
          <tr key={c.id}><td><code>{c.code}</code></td><td>{c.discount_percent}%</td><td>{PLAN_FOR[c.applies_to]}</td><td>{c.used_count} of {c.max_uses}</td><td>{pktDay(c.expires_at)}</td><td>{state(c)}</td>
            <td><form action={setPromoDisabled}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="disable" value={c.disabled_at ? "0" : "1"} /><button className="btn-ghost">{c.disabled_at ? "Enable" : "Disable"}</button></form></td></tr>))}
        {!codes?.length && <tr><td colSpan={7} className="muted">No promo codes yet.</td></tr>}
      </tbody></table></div>
      <h2 style={{ fontSize: 20, margin: "22px 0 10px" }}>Redemptions</h2>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Student</th><th>Code</th><th>Discount</th><th>Plan</th><th>Paid</th><th>Status</th><th>Date</th></tr></thead><tbody>
        {used?.map((r) => { const st = r.profiles as unknown as { display_name: string; whatsapp: string } | null; return (
          <tr key={r.id}><td><Link href={`/admin/students/${r.student_id}`}><b>{st?.display_name}</b></Link><br /><span className="muted">{st?.whatsapp}</span></td><td><code>{r.code}</code></td><td>{r.discount_percent}%</td><td>{r.plan}</td>
            <td>Rs {r.amount_pkr.toLocaleString("en-US")}</td><td>{{ pending: "Waiting for payment check", applied: "Plan given", released: "Payment rejected — use given back" }[r.status as string] ?? r.status}</td>
            <td>{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi" })}</td></tr>); })}
        {!used?.length && <tr><td colSpan={7} className="muted">No redemptions yet.</td></tr>}
      </tbody></table></div></>);
  }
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
  const q = (sp.q ?? "").trim().replace(/[%_,()]/g, " ").slice(0, 80);
  const planF = PLAN_FILTER.some(([k]) => k && k === sp.plan) ? sp.plan! : "";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const { data, error } = await db.rpc("admin_students", { p_plan: planF || null, p_q: q || null, p_limit: PAGE, p_offset: (page - 1) * PAGE });
  const rows = (data ?? []) as StudentRow[];
  const count = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(count / PAGE));
  const qs = (o: { plan?: string; page?: number }) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    const pl = o.plan ?? planF; if (pl) u.set("plan", pl);
    if (o.page && o.page > 1) u.set("page", String(o.page));
    return u.toString();
  };
  return (
    <>
      <div className="page-head"><h1>Students</h1></div>{tabs}
      <form className="inline-form" role="search" style={{ marginBottom: 12 }}>
        {planF && <input type="hidden" name="plan" value={planF} />}
        <input name="q" defaultValue={q} placeholder="Name, email, college, university or WhatsApp" aria-label="Search students" style={{ minHeight: 44, minWidth: 280, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 10 }} />
        <button className="btn-ghost">Search</button>
      </form>
      <div className="inline-form" style={{ marginBottom: 12, display: "flex" }}>
        <nav aria-label="Filter by plan" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {PLAN_FILTER.map(([k, l]) => <Link key={l} className="chip" href={`/admin/students?${qs({ plan: k })}`} aria-current={planF === k ? "page" : undefined} aria-selected={planF === k}>{l}</Link>)}
        </nav>
        <span style={{ flex: 1 }} />
        <span className="muted">{count} student{count === 1 ? "" : "s"}</span>
        <a className="btn-ghost" href={`/admin/students/export?${qs({})}`} download>Download CSV</a>
      </div>
      {error && <p className="notice" role="alert">{isMissingFn(error) ? <>The student list needs the database update <code>supabase/migrations/0019_promo_codes_student_list.sql</code>. Run it in the Supabase SQL editor.</> : "Could not load students. Please reload."}</p>}
      <div className="card table-wrap"><table className="t"><thead><tr><th>Name</th><th>Email</th><th>WhatsApp</th><th>College / University</th><th>Year</th><th>Plan</th><th>Plan start</th><th>Plan end</th><th>Status</th></tr></thead><tbody>
        {rows.map((s) => (
          <tr key={s.id}><td><Link href={`/admin/students/${s.id}`}><b>{s.display_name}</b></Link></td><td>{s.email}</td><td>{s.whatsapp}</td><td>{s.college}<br /><span className="muted">{s.university}</span></td><td>{s.year}</td>
            <td>{{ free: "Free", monthly: "Monthly", yearly: "Yearly" }[s.plan] ?? s.plan}</td><td>{pktDay(s.plan_starts_at)}</td><td>{pktDay(s.plan_ends_at)}</td><td>{s.account_status}</td></tr>
        ))}{!rows.length && !error && <tr><td colSpan={9} className="muted">No students found.</td></tr>}
      </tbody></table></div>
      <div className="inline-form" style={{ marginTop: 12 }}>{page > 1 && <Link className="btn-ghost" href={`/admin/students?${qs({ page: page - 1 })}`}>Previous</Link>}<span>Page {page} of {pages}</span>{page < pages && <Link className="btn-ghost" href={`/admin/students?${qs({ page: page + 1 })}`}>Next</Link>}</div>
    </>
  );
}

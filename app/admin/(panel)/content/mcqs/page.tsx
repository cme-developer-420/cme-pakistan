import { GetForm, SubmitButton } from "@/components/Form";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE = 25;
const STATUSES = ["draft", "waiting_for_checking", "published", "hidden"];

export default async function McqList({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const viewer = await requireAdmin(["author", "reviewer", "superadmin"]);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const db = createAdminClient();
  let query = db.from("mcqs").select("id, public_id, stem, status, topics(title)", { count: "exact" }).neq("status", "removed");
  if (sp.status && STATUSES.includes(sp.status)) query = query.eq("status", sp.status);
  if (q) {
    if (/^cme-\d+$/i.test(q)) query = query.eq("public_id", q.toUpperCase());
    else {
      const safe = q.replace(/[%,()]/g, " ");
      const { data: t } = await db.from("topics").select("id").ilike("title", `%${safe}%`).limit(200);
      const ids = (t ?? []).map((x) => x.id);
      query = query.or(`stem.ilike.%${safe}%${ids.length ? `,topic_id.in.(${ids.join(",")})` : ""}`);
    }
  }
  const { data, count } = await query.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const canEdit = viewer.role === "author" || viewer.role === "superadmin";
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) => `/admin/content/mcqs?${new URLSearchParams({ ...(q && { q }), ...(sp.status && { status: sp.status }), page: String(p) })}`;
  return (
    <div className="stack">
      <GetForm action="/admin/content/mcqs" className="inline-form admin-find" role="search">
        <input name="q" defaultValue={q} placeholder="Find by ID (CME-1042), word or topic" aria-label="Search questions" style={{ minHeight: 44, minWidth: 260, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 10 }} />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" style={{ minHeight: 44, padding: "0 12px", border: "1px solid var(--border-strong)", borderRadius: 8, background: "var(--surface)", font: "inherit" }}>
          <option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
        </select>
        <SubmitButton className="btn-ghost" busy="Searching…">Search</SubmitButton>
        {canEdit && <><Link className="btn-primary" style={{ display: "inline-grid", placeItems: "center", padding: "0 18px" }} href="/admin/content/mcqs/new">Add a question</Link>
          <Link className="btn-ghost" style={{ display: "inline-grid", placeItems: "center" }} href="/admin/content/mcqs/import">Import from Excel/CSV</Link></>}
      </GetForm>
      <div className="card table-wrap"><table className="t"><thead><tr><th>ID</th><th>Question</th><th>Topic</th><th>Status</th></tr></thead><tbody>
        {data?.map((m) => (
          <tr key={m.id}><td><Link href={`/admin/content/mcqs/${m.id}`}><b>{m.public_id ?? "—"}</b></Link></td>
            <td><Link href={`/admin/content/mcqs/${m.id}`}>{m.stem.slice(0, 110)}</Link></td>
            <td>{(m.topics as unknown as { title: string } | null)?.title}</td>
            <td><span className={`status-pill ${m.status}`}>{m.status.replaceAll("_", " ")}</span></td></tr>
        ))}
        {!data?.length && <tr><td colSpan={4} className="muted">No questions yet.</td></tr>}
      </tbody></table></div>
      <div className="inline-form">{page > 1 && <Link className="btn-ghost" href={href(page - 1)}>Previous</Link>}<span>{`Page ${page} of ${pages}`}</span>{page < pages && <Link className="btn-ghost" href={href(page + 1)}>Next</Link>}</div>
    </div>
  );
}

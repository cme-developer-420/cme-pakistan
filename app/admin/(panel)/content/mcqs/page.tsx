import { GetForm, SubmitButton } from "@/components/Form";
import Link from "@/components/Link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { manyMcqs } from "./actions";

const PAGE = 25;
const STATUSES = ["draft", "waiting_for_checking", "published", "hidden"];

export default async function McqList({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; batch?: string; imported?: string; skipped?: string; sent?: string; removed?: string; left?: string }> }) {
  const viewer = await requireAdmin(["author", "reviewer", "superadmin"]);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const db = createAdminClient(), canEdit = viewer.role === "author" || viewer.role === "superadmin";
  const batch = /^[0-9a-f-]{36}$/.test(sp.batch ?? "") ? sp.batch! : "", drafts = canEdit && sp.status === "draft", size = batch ? 200 : PAGE; // one import is shown whole, in the order of the document
  let query = db.from("mcqs").select("id, public_id, stem, status, topics(title)", { count: "exact" }).neq("status", "removed");
  if (sp.status && STATUSES.includes(sp.status)) query = query.eq("status", sp.status);
  if (batch) query = query.eq("import_batch_id", batch);
  if (q) {
    if (/^cme-\d+$/i.test(q)) query = query.eq("public_id", q.toUpperCase());
    else {
      const safe = q.replace(/[%,()]/g, " ");
      const { data: t } = await db.from("topics").select("id").ilike("title", `%${safe}%`).limit(200);
      const ids = (t ?? []).map((x) => x.id);
      query = query.or(`stem.ilike.%${safe}%${ids.length ? `,topic_id.in.(${ids.join(",")})` : ""}`);
    }
  }
  const { data, count } = await query.order("created_at", { ascending: !!batch }).range((page - 1) * size, page * size - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  const href = (p: number) => `/admin/content/mcqs?${new URLSearchParams({ ...(q && { q }), ...(sp.status && { status: sp.status }), ...(batch && { batch }), page: String(p) })}`;
  return (
    <div className="stack">
      <GetForm action="/admin/content/mcqs" className="inline-form admin-find" role="search">
        <input name="q" defaultValue={q} placeholder="Find by ID (CME-1042), word or topic" aria-label="Search questions" style={{ minHeight: 44, minWidth: 260, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 10 }} />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" style={{ minHeight: 44, padding: "0 12px", border: "1px solid var(--border-strong)", borderRadius: 8, background: "var(--surface)", font: "inherit" }}>
          <option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
        </select>
        <SubmitButton className="btn-ghost" busy="Searching…">Search</SubmitButton>
        {canEdit && <><Link className="btn-primary" style={{ display: "inline-grid", placeItems: "center", padding: "0 18px" }} href="/admin/content/mcqs/new">Add a question</Link>
          <Link className="btn-ghost" style={{ display: "inline-grid", placeItems: "center" }} href="/admin/content/mcqs/import">Import questions</Link></>}
      </GetForm>
      {sp.imported && <p className="status-ok">{`${sp.imported} sent to Check & Publish as one batch${Number(sp.skipped) ? `, ${sp.skipped} skipped` : ""}. `}{viewer.role === "superadmin" && <Link href="/admin/check">Open Check &amp; Publish</Link>}</p>}
      {sp.sent && <p className="status-ok">{`${sp.sent} sent for checking.${Number(sp.left) ? ` ${sp.left} stayed drafts: they are not complete yet.` : ""}`}</p>}{sp.removed && <p className="status-ok">{`${sp.removed} removed.`}</p>}
      <form action={manyMcqs} className="stack">
      <div className="card table-wrap"><table className="t"><thead><tr>{drafts && <th><span className="sr-only">Choose</span></th>}<th>ID</th><th>Question</th><th>Topic</th><th>Status</th></tr></thead><tbody>
        {data?.map((m) => (
          <tr key={m.id}>{drafts && <td><input type="checkbox" name="id" value={m.id} aria-label={`Choose: ${m.stem.slice(0, 60)}`} /></td>}<td><Link href={`/admin/content/mcqs/${m.id}`}><b>{m.public_id ?? "—"}</b></Link></td>
            <td><Link href={`/admin/content/mcqs/${m.id}`}>{m.stem.slice(0, 110)}</Link></td>
            <td>{(m.topics as unknown as { title: string } | null)?.title}</td>
            <td><span className={`status-pill ${m.status}`}>{m.status.replaceAll("_", " ")}</span></td></tr>
        ))}
        {!data?.length && <tr><td colSpan={5} className="muted">No questions here.</td></tr>}
      </tbody></table></div>
      {drafts && !!data?.length && <div className="inline-form"><SubmitButton className="btn-primary" busy="Sending…" name="op" value="send">Send the ticked questions for checking</SubmitButton><SubmitButton className="btn-ghost" busy="Removing…" name="op" value="remove" confirm={{ title: "Remove the ticked questions?", text: "Every draft you ticked on this page goes. You can restore them for a few days under Removed.", yes: "Remove", danger: true }}>Remove the ticked questions</SubmitButton></div>}
      </form>
      <div className="inline-form">{page > 1 && <Link className="btn-ghost" href={href(page - 1)}>Previous</Link>}<span>{`Page ${page} of ${pages}`}</span>{page < pages && <Link className="btn-ghost" href={href(page + 1)}>Next</Link>}</div>
    </div>
  );
}

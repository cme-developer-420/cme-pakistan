import { GetForm, SubmitButton } from "@/components/Form";
import Link from "@/components/Link";
import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { createAdminClient } from "@/lib/supabase/admin";
import { NOTE_KIND, type NoteKind } from "@/lib/student/catalog";

const PAGE = 50, STATUSES = ["draft", "waiting_for_checking", "published", "hidden"];

export default async function NotesList({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; status?: string; page?: string }> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]), sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 100), kind = sp.kind && sp.kind in NOTE_KIND ? sp.kind : "", status = STATUSES.includes(sp.status ?? "") ? sp.status! : "";
  const [{ data }, topics] = await Promise.all([
    createAdminClient().from("notes").select("id, title, kind, status, text_status, topic_id").neq("status", "removed").order("created_at", { ascending: false }).limit(5000), topicOptions()]);
  const place = new Map(topics.map((t) => [t.id, t.label]));
  const hits = (data ?? []).filter((n) => (!kind || n.kind === kind) && (!status || n.status === status) && (!q || `${n.title} ${place.get(n.topic_id)}`.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(hits.length / PAGE)), page = Math.min(pages, Math.max(1, parseInt(sp.page ?? "1", 10) || 1));
  const href = (p: number) => `/admin/content/notes?${new URLSearchParams({ ...(q && { q }), ...(kind && { kind }), ...(status && { status }), page: String(p) })}`;
  return (
    <div className="stack">
      <GetForm action="/admin/content/notes" className="inline-form admin-find" role="search">
        <input name="q" defaultValue={q} placeholder="Title, topic or subject" aria-label="Search notes" />
        <select name="kind" defaultValue={kind} aria-label="Kind"><option value="">Both kinds</option>{Object.entries(NOTE_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select name="status" defaultValue={status} aria-label="Status"><option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select>
        <SubmitButton className="btn-ghost" busy="Searching…">Search</SubmitButton>
        {(v.role === "author" || v.role === "superadmin") && <Link className="btn-primary" style={{ display: "inline-grid", placeItems: "center", padding: "0 20px" }} href="/admin/content/notes/new">Add notes</Link>}
      </GetForm>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Title</th><th>Kind</th><th>Topic</th><th>Status</th><th>PDF</th></tr></thead><tbody>
        {hits.slice((page - 1) * PAGE, page * PAGE).map((n) => (
          <tr key={n.id}><td><Link href={`/admin/content/notes/${n.id}`}><b>{n.title}</b></Link></td><td>{NOTE_KIND[n.kind as NoteKind]}</td>
            <td><Link href={`/admin/content?topic=${n.topic_id}#topic-${n.topic_id}`}>{place.get(n.topic_id)}</Link></td>
            <td><span className={`status-pill ${n.status}`}>{n.status.replaceAll("_", " ")}</span></td>
            <td>{n.text_status === "ready" ? "Ready" : n.text_status === "failed" ? "Failed, try again" : "Preparing…"}</td></tr>
        ))}
        {!hits.length && <tr><td colSpan={5} className="muted">{q || kind || status ? "No notes match this search." : "No notes yet."}</td></tr>}
      </tbody></table></div>
      {pages > 1 && <nav className="inline-form" aria-label="Pages">{page > 1 && <Link className="btn-ghost" href={href(page - 1)}>Previous</Link>}<span className="muted">{`Page ${page} of ${pages}`}</span>{page < pages && <Link className="btn-ghost" href={href(page + 1)}>Next</Link>}</nav>}
    </div>
  );
}

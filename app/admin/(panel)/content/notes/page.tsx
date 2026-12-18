import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function NotesList() {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const { data } = await createAdminClient().from("notes").select("id, title, kind, status, text_status, topic_id, topics(title)").neq("status", "removed").order("created_at", { ascending: false }).limit(200);
  return (
    <div className="stack">
      {(v.role === "author" || v.role === "superadmin") && <div><Link className="btn-primary" style={{ display: "inline-grid", placeItems: "center", padding: "0 20px" }} href="/admin/content/notes/new">Add notes</Link></div>}
      <div className="card table-wrap"><table className="t"><thead><tr><th>Title</th><th>Kind</th><th>Topic</th><th>Status</th><th>PDF</th></tr></thead><tbody>
        {data?.map((n) => (
          <tr key={n.id}><td><Link href={`/admin/content/notes/${n.id}`}><b>{n.title}</b></Link></td><td>{n.kind}</td>
            <td>{(n.topics as unknown as { title: string } | null)?.title ?? <span className="status-err">No topic</span>}</td>
            <td><span className={`status-pill ${n.status}`}>{n.status.replaceAll("_", " ")}</span></td>
            <td>{n.text_status === "ready" ? "Ready" : n.text_status === "failed" ? "Failed — try again" : "Preparing…"}</td></tr>
        ))}
        {!data?.length && <tr><td colSpan={5} className="muted">No notes yet.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function ChapterList() {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const { data } = await createAdminClient().from("textbook_chapters").select("id, title, status, text_status, chapter_topics(topic_id)").neq("status", "removed").order("created_at", { ascending: false }).limit(200);
  return (
    <div className="stack">
      {(v.role === "author" || v.role === "superadmin") && <div><Link className="btn-primary" style={{ display: "inline-grid", placeItems: "center", padding: "0 20px" }} href="/admin/content/chapters/new">Add a textbook chapter</Link></div>}
      <div className="card table-wrap"><table className="t"><thead><tr><th>Chapter</th><th>Topics</th><th>Status</th><th>PDF</th></tr></thead><tbody>
        {data?.map((c) => (
          <tr key={c.id}><td><Link href={`/admin/content/chapters/${c.id}`}><b>{c.title}</b></Link></td>
            <td>{(c.chapter_topics as unknown[]).length || <span className="status-err">No topic</span>}</td>
            <td><span className={`status-pill ${c.status}`}>{c.status.replaceAll("_", " ")}</span></td>
            <td>{c.text_status === "ready" ? "Ready" : c.text_status === "failed" ? "Failed — try again" : "Preparing…"}</td></tr>
        ))}
        {!data?.length && <tr><td colSpan={4} className="muted">No chapters yet.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

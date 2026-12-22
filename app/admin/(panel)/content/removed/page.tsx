import { pktDay } from "@/lib/time";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ConfirmButton } from "@/components/ConfirmButton";
import { fileLifecycle } from "../files";
import { mcqLifecycle } from "../mcqs/actions";

export default async function RemovedPage() {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const db = createAdminClient();
  const [m, n, c] = await Promise.all([
    db.from("mcqs").select("id, public_id, stem, purge_after, purged_at").eq("status", "removed").is("purged_at", null),
    db.from("notes").select("id, title, purge_after, purged_at").eq("status", "removed").is("purged_at", null),
    db.from("textbook_chapters").select("id, title, purge_after, purged_at").eq("status", "removed").is("purged_at", null),
  ]);
  const canEdit = v.role === "author" || v.role === "superadmin";
  const when = (d: string | null) => (d ? pktDay(d) : "—");
  const row = (kind: "mcq" | "notes" | "chapters", id: string, title: string, purge: string | null) => (
    <tr key={kind + id}><td>{title}</td><td>{kind === "mcq" ? "Question" : kind === "notes" ? "Notes" : "Chapter"}</td><td>{when(purge)}</td>
      <td>{canEdit && (
        <div className="inline-form">
          <form action={kind === "mcq" ? mcqLifecycle : fileLifecycle}><input type="hidden" name="id" value={id} />{kind !== "mcq" && <input type="hidden" name="table" value={kind} />}<input type="hidden" name="op" value="restore" /><button className="btn-ghost">Restore</button></form>
          <form action={kind === "mcq" ? mcqLifecycle : fileLifecycle}><input type="hidden" name="id" value={id} />{kind !== "mcq" && <input type="hidden" name="table" value={kind} />}<input type="hidden" name="op" value="purge" /><ConfirmButton message="Delete for good? The file, its text and its AI material are erased and this cannot be undone." className="btn-danger">Delete for good</ConfirmButton></form>
        </div>)}</td></tr>
  );
  return (
    <div className="stack">
      <p className="muted">Removed items are already hidden from students. They are deleted for good automatically on the date shown (files and text included), or you can restore them before then. Question IDs are never reused.</p>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Item</th><th>Kind</th><th>Deleted for good on</th><th /></tr></thead><tbody>
        {m.data?.map((x) => row("mcq", x.id, `${x.public_id ?? "—"} ${x.stem.slice(0, 70)}`, x.purge_after))}
        {n.data?.map((x) => row("notes", x.id, x.title, x.purge_after))}
        {c.data?.map((x) => row("chapters", x.id, x.title, x.purge_after))}
        {!m.data?.length && !n.data?.length && !c.data?.length && <tr><td colSpan={4} className="muted">Nothing removed.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

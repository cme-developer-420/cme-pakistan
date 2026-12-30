import { SubmitButton } from "@/components/Form";
import { pktDay } from "@/lib/time";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ConfirmButton } from "@/components/ConfirmButton";
import { fileLifecycle } from "../files";
import { mcqLifecycle } from "../mcqs/actions";
import { cardLifecycle } from "../flashcards/actions";
import { addDays, pktDate } from "@/lib/time";

export default async function RemovedPage() {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const db = createAdminClient();
  const [m, n, f] = await Promise.all([
    db.from("mcqs").select("id, public_id, stem, purge_after, purged_at").eq("status", "removed").is("purged_at", null),
    db.from("notes").select("id, title, purge_after, purged_at").eq("status", "removed").is("purged_at", null),
    db.from("flashcards").select("id, front, removed_at").eq("status", "removed").limit(300),
  ]);
  const act = { mcq: mcqLifecycle, card: cardLifecycle, notes: fileLifecycle }, NAME = { mcq: "Question", card: "Flashcard", notes: "Notes" };
  const canEdit = v.role === "author" || v.role === "superadmin";
  const when = (d: string | null) => (d ? pktDay(d) : "—");
  const row = (kind: keyof typeof act, id: string, title: string, purge: string | null) => (
    <tr key={kind + id}><td>{title}</td><td>{NAME[kind]}</td><td>{when(purge)}</td>
      <td>{canEdit && (
        <div className="inline-form">
          <form action={act[kind]}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="restore" /><SubmitButton className="btn-ghost" busy="Restoring…">Restore</SubmitButton></form>
          <form action={act[kind]}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="purge" /><ConfirmButton ask={{ title: "Delete for good?", text: `${NAME[kind]} “${title.slice(0, 80)}”: everything stored for it is erased, with its file or pictures. This cannot be undone.`, yes: "Delete for good", danger: true }} className="btn-danger">Delete for good</ConfirmButton></form>
        </div>)}</td></tr>
  );
  return (
    <div className="stack">
      <p className="muted">Removed items are already hidden from students. They are deleted for good automatically on the date shown (files and text included), or you can restore them before then. Question IDs are never reused.</p>
      <div className="card table-wrap"><table className="t"><thead><tr><th>Item</th><th>Kind</th><th>Deleted for good on</th><th /></tr></thead><tbody>
        {m.data?.map((x) => row("mcq", x.id, `${x.public_id ?? "—"} ${x.stem.slice(0, 70)}`, x.purge_after))}
        {n.data?.map((x) => row("notes", x.id, x.title, x.purge_after))}
        {f.data?.map((x) => row("card", x.id, x.front.slice(0, 80), x.removed_at && addDays(pktDate(new Date(x.removed_at)), 7)))}
        {!f.data?.length && !m.data?.length && !n.data?.length && <tr><td colSpan={4} className="muted">Nothing removed.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

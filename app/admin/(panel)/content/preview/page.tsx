import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { PreviewPicker } from "./PreviewPicker";
import { savePreview } from "./actions";

export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin(["reviewer", "superadmin"]);
  const sp = await searchParams;
  const db = createAdminClient();
  const [{ data: m }, { data: n }, { data: fp }] = await Promise.all([
    db.from("mcqs").select("id, public_id, stem").eq("status", "published").order("public_id").limit(500),
    db.from("notes").select("id, title, kind").eq("status", "published").order("title").limit(200),
    db.from("free_preview").select("kind, item_id"),
  ]);
  return (
    <>
      <p className="muted">Every free student sees the same fixed set: exactly 10 published MCQs and 2 published notes (start of one subject in the first block).</p>
      {sp.saved && <p className="status-ok">Saved.</p>}{sp.error && <p className="error" role="alert">{sp.error}</p>}
      <PreviewPicker action={savePreview}
        mcqs={(m ?? []).map((x) => ({ id: x.id, label: `${x.public_id} — ${x.stem.slice(0, 80)}` }))}
        notes={(n ?? []).map((x) => ({ id: x.id, label: `${x.title} (${x.kind})` }))}
        chosenMcqs={(fp ?? []).filter((x) => x.kind === "mcq").map((x) => x.item_id)} chosenNotes={(fp ?? []).filter((x) => x.kind === "note").map((x) => x.item_id)} />
    </>
  );
}

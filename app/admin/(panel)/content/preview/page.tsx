import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { NOTE_KIND, type NoteKind } from "@/lib/student/catalog";
import { PreviewPicker } from "./PreviewPicker";
import { savePreview } from "./actions";

export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin(["reviewer", "superadmin"]);
  const sp = await searchParams;
  const db = createAdminClient();
  const [{ data: m }, { data: n }, { data: fp }] = await Promise.all([
    db.from("mcqs").select("id, public_id, stem").eq("status", "published").order("public_id").limit(500),
    db.from("notes").select("id, title, kind, topics(title)").eq("status", "published").order("title").limit(1000),
    db.from("free_preview").select("kind, item_id"),
  ]);
  const live = { mcq: new Set((m ?? []).map((x) => x.id)), note: new Set((n ?? []).map((x) => x.id)) }, chosen = (k: "mcq" | "note") => (fp ?? []).filter((x) => x.kind === k && live[k].has(x.item_id)).map((x) => x.item_id as string);
  return (
    <>
      <p className="muted">Every free student sees the same fixed set: exactly 10 published MCQs and 2 published notes (start of one subject in the first block).</p>
      {sp.saved && <p className="status-ok">Saved.</p>}{sp.error && <p className="error" role="alert">{sp.error}</p>}
      <PreviewPicker action={savePreview}
        mcqs={(m ?? []).map((x) => ({ id: x.id, label: `${x.public_id} — ${x.stem.slice(0, 80)}` }))}
        notes={(n ?? []).map((x) => ({ id: x.id, label: `${x.title} (${NOTE_KIND[x.kind as NoteKind]}, ${(x.topics as unknown as { title: string } | null)?.title ?? ""})` }))}
        chosenMcqs={chosen("mcq")} chosenNotes={chosen("note")} />
    </>
  );
}

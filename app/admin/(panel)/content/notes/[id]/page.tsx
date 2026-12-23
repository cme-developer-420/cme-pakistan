import { Icon } from "@/components/Icon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { FileLifecycle } from "../../FileLifecycle";
import { ReplaceForm } from "../../FileForms";

export default async function NoteDetail({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: n } = await createAdminClient().from("notes").select("id,title,kind,status,text_status,text_error,page_count,review_note,topics(title)").eq("id", id).maybeSingle();
  if (!n) notFound();
  const canEdit = v.role === "author" || v.role === "superadmin";
  return (
    <div className="stack">
      <Link href="/admin/content/notes" className="back-link"><Icon name="back" size={16} /> All notes</Link>
      <h2>{n.title}</h2>
      <p className="muted">{`${n.kind ?? ""} notes · ${(n.topics as unknown as { title: string } | null)?.title ?? "no topic"} · `}{n.page_count ?? "?"} pages</p>
      {n.review_note && <p className="notice">{`Reviewer’s note: ${n.review_note ?? ""}`}</p>}
      <FileLifecycle id={n.id} table="notes" status={n.status} textStatus={n.text_status} textError={n.text_error} canEdit={canEdit} />
      {canEdit && ["draft", "published", "hidden"].includes(n.status) && <ReplaceForm id={n.id} table="notes" published={n.status !== "draft"} />}
    </div>
  );
}

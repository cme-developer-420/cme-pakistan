import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { mcqPreview } from "@/lib/admin/preview";
import { McqPreview } from "../McqPreview";
import { topicOptions } from "@/lib/admin/hierarchy";
import { ConfirmButton } from "@/components/ConfirmButton";
import { McqForm } from "../McqForm";
import { mcqLifecycle } from "../actions";

export default async function EditMcq({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; edit?: string }> }) {
  const viewer = await requireAdmin(["author", "reviewer", "superadmin"]);
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createAdminClient();
  const { data: m } = await db.from("mcqs").select("*, mcq_options(*)").eq("id", id).maybeSingle();
  if (!m) notFound();
  const topics = await topicOptions();
  const topic = topics.find((t) => t.id === m.topic_id)?.label ?? "";
  const shown = await mcqPreview(m, m.mcq_options ?? []), canEdit = viewer.role === "author" || viewer.role === "superadmin";
  const options = [...(m.mcq_options ?? [])].sort((a: { position: number }, b: { position: number }) => a.position - b.position);
  const life = (op: string, label: string, danger = false) => (
    <form action={mcqLifecycle} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={op} />
      <ConfirmButton message={danger ? "Remove this question? Students stop seeing it at once. You can restore it for a few days before it is deleted for good." : "Continue?"} className={danger ? "btn-danger" : "btn-ghost"}>{label}</ConfirmButton></form>
  );
  return (
    <>
      <Link href="/admin/content/mcqs" className="back-link"><Icon name="back" size={16} /> All questions</Link>
      <div className="page-head">
        <h2>{m.public_id ?? "No ID yet (assigned when first published)"}</h2>
        <span className={`status-pill ${m.status}`}>{m.status === "waiting_for_checking" ? "Waiting for checking" : m.status[0].toUpperCase() + m.status.slice(1)}</span>
      </div>
      {sp.saved && <p className="status-ok">Saved.</p>}
      {sp.edit && <p className="status-ok">Your change was sent for checking. Students still see the current version.</p>}
      {m.review_note && <p className="notice">{`Reviewer’s note: ${m.review_note ?? ""}`}</p>}
      {canEdit && (m.status === "draft" || m.status === "published" || m.status === "hidden")
        ? <McqForm topics={topics.map((t) => t.label)} initial={{ id, topic, stem: m.stem, difficulty: m.difficulty, source_tag: m.source_tag, key_point: m.key_point, image: shown.image?.url, explanation_image: shown.answer.image?.url, options, published: m.status !== "draft" }} />
        : <div className="card"><McqPreview {...shown} /></div>}
      {canEdit && (
        <div className="inline-form" style={{ marginTop: 16 }}>
          {m.status === "published" && life("hide", "Hide from students")}
          {m.status === "hidden" && life("unhide", "Show to students again")}
          {m.status === "waiting_for_checking" && life("recall", "Take back to draft")}
          {m.status === "removed" && life("restore", "Restore")}
          {m.status !== "removed" && life("remove", "Remove", true)}
        </div>
      )}
    </>
  );
}

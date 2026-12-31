import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { mcqPreview } from "@/lib/admin/preview";
import { McqPreview } from "../McqPreview";
import { topicOptions } from "@/lib/admin/hierarchy";
import { ConfirmButton } from "@/components/ConfirmButton";
import type { Question } from "@/components/Form";
import { McqForm } from "../McqForm";
import { mcqLifecycle } from "../actions";

export default async function EditMcq({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; edit?: string }> }) {
  const viewer = await requireAdmin(["author", "reviewer", "superadmin"]);
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createAdminClient();
  const { data: m } = await db.from("mcqs").select("*, mcq_options(*)").eq("id", id).maybeSingle();
  if (!m) notFound();
  const canEdit = viewer.role === "author" || viewer.role === "superadmin";
  // A change that is still waiting is what the form shows, so that sending again keeps it and does not undo it.
  const [topics, { data: waiting }] = await Promise.all([topicOptions(), db.from("content_edits").select("payload").eq("target_kind", "mcq").eq("target_id", id).eq("status", "waiting_for_checking").order("created_at", { ascending: false }).limit(1)]);
  const p = canEdit && (m.status === "published" || m.status === "hidden") ? waiting?.[0]?.payload : undefined;
  const now = p ? { ...m, ...p, image_r2_key: p.new_image_key ?? (p.remove_image ? null : m.image_r2_key), explanation_image_r2_key: p.new_explanation_image_key ?? (p.remove_explanation_image ? null : m.explanation_image_r2_key) } : m;
  const topic = topics.find((t) => t.id === now.topic_id)?.label ?? "";
  const shown = await mcqPreview(now, p?.options ?? m.mcq_options ?? []);
  const options = p?.options ?? [...(m.mcq_options ?? [])].sort((a: { position: number }, b: { position: number }) => a.position - b.position);
  const what = `“${m.stem.slice(0, 80)}${m.stem.length > 80 ? "…" : ""}”`, ASK: Record<string, Question> = {
    hide: { title: "Hide this question?", text: `${what} is hidden from students at once. You can show it again at any time.`, yes: "Hide" },
    unhide: { title: "Show this question again?", text: `Students can see and practise ${what} again.`, yes: "Show" },
    recall: { title: "Take this question back?", text: `${what} becomes a draft again and leaves the list of the reviewers.`, yes: "Take back" },
    restore: { title: "Restore this question?", text: `${what} comes back. Students see it only after you show or publish it.`, yes: "Restore" },
    remove: { title: "Remove this question?", text: `${what} is removed and students stop seeing it at once. You can restore it for a few days before it is deleted for good.`, yes: "Remove", danger: true },
  };
  const life = (op: string, label: string) => (
    <form action={mcqLifecycle} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={op} />
      <ConfirmButton ask={ASK[op]} className={ASK[op].danger ? "btn-danger" : "btn-ghost"}>{label}</ConfirmButton></form>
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
      {m.formatted && canEdit && <p className="muted small">This question keeps its formatting from Word. A part you change here shows as plain text; the parts you leave stay formatted.</p>}
      {m.review_note && <p className="notice">{`Reviewer’s note: ${m.review_note ?? ""}`}</p>}
      {p && !sp.edit && <p className="notice">A change to this question is waiting for checking. It is what you see below; sending again replaces it.</p>}
      {canEdit && (m.status === "draft" || m.status === "published" || m.status === "hidden")
        ? <McqForm key={JSON.stringify(p ?? null)} topics={topics.map((t) => t.label)} initial={{ id, topic, stem: now.stem, difficulty: now.difficulty, source_tag: now.source_tag, key_point: now.key_point, image: shown.image?.url, explanation_image: shown.answer.image?.url, options, published: m.status !== "draft" }} />
        : <div className="card"><McqPreview {...shown} /></div>}
      {canEdit && (
        <div className="inline-form" style={{ marginTop: 16 }}>
          {m.status === "published" && life("hide", "Hide from students")}
          {m.status === "hidden" && life("unhide", "Show to students again")}
          {m.status === "waiting_for_checking" && life("recall", "Take back to draft")}
          {m.status === "removed" && life("restore", "Restore")}
          {m.status !== "removed" && life("remove", "Remove")}
        </div>
      )}
    </>
  );
}

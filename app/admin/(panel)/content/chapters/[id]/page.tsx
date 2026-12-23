import { Icon } from "@/components/Icon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { FileLifecycle } from "../../FileLifecycle";
import { ReplaceForm, TicksEditor } from "../../FileForms";

export default async function ChapterDetail({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createAdminClient();
  const { data: c } = await db.from("textbook_chapters").select("id,title,status,text_status,text_error,page_count,review_note,chapter_topics(topic_id,page_from,page_to)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const topics = await topicOptions();
  const label = (tid: string) => topics.find((t) => t.id === tid)?.label ?? "";
  const canEdit = v.role === "author" || v.role === "superadmin";
  return (
    <div className="stack">
      <Link href="/admin/content/chapters" className="back-link"><Icon name="back" size={16} /> All chapters</Link>
      <h2>{c.title}</h2>
      <p className="muted">{c.page_count ?? "?"} pages</p>
      {c.review_note && <p className="notice">{`Reviewer’s note: ${c.review_note ?? ""}`}</p>}
      <FileLifecycle id={c.id} table="chapters" status={c.status} textStatus={c.text_status} textError={c.text_error} canEdit={canEdit} />
      {canEdit && ["draft", "published", "hidden"].includes(c.status)
        ? <TicksEditor id={c.id} topics={topics.map((t) => t.label)} initial={(c.chapter_topics as { topic_id: string; page_from: number; page_to: number }[]).map((t) => ({ label: label(t.topic_id), from: t.page_from, to: t.page_to }))} />
        : <ul className="list">{(c.chapter_topics as { topic_id: string; page_from: number; page_to: number }[]).map((t) => <li key={t.topic_id}>{`${label(t.topic_id)} — pages ${t.page_from}–${t.page_to}`}</li>)}</ul>}
      {canEdit && ["draft", "published", "hidden"].includes(c.status) && <ReplaceForm id={c.id} table="chapters" published={c.status !== "draft"} />}
    </div>
  );
}

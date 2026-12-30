import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { NOTE_KIND, plural, type NoteKind } from "@/lib/student/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { StillPreparing } from "../../../Sending";
import { FileLifecycle } from "../../FileLifecycle";
import { NoteForm } from "../../FileForms";

export default async function NoteDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]), { id } = await params, { saved } = await searchParams, db = createAdminClient();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [{ data: n }, topics, { data: edits }, { data: free }] = await Promise.all([
    db.from("notes").select("id,title,kind,status,text_status,text_error,page_count,review_note,topic_id,r2_key").eq("id", id).maybeSingle(), topicOptions(),
    db.from("content_edits").select("status,review_note,payload").eq("target_kind", "note").eq("target_id", id).order("created_at", { ascending: false }).limit(1),
    db.from("free_preview").select("item_id").eq("kind", "note").eq("item_id", id),
  ]);
  if (!n) notFound();
  const canEdit = v.role === "author" || v.role === "superadmin", kind = NOTE_KIND[n.kind as NoteKind], last = edits?.[0], waiting = last?.status === "waiting_for_checking" ? (last.payload as { file?: string; title?: string; kind?: NoteKind; topic_id?: string }) : null; // the form shows it, so sending again keeps it
  const url = n.r2_key && r2Configured() ? await r2SignedUrl(n.r2_key, 600) : null;
  return (
    <div className="stack">
      <Link href="/admin/content/notes" className="back-link"><Icon name="back" size={16} /> All notes</Link>
      <div><h2>{n.title}</h2><p className="muted" style={{ margin: "4px 0 0" }}>{`${kind}, ${n.page_count ? plural(n.page_count, "page") : "pages not read yet"}. `}<Link href={`/admin/content?topic=${n.topic_id}#topic-${n.topic_id}`}>{topics.find((t) => t.id === n.topic_id)?.label}</Link></p></div>
      {saved && <p className="status-ok" role="status">{saved === "now" ? "Saved." : "The change was sent for checking."}</p>}
      {waiting && (waiting.file ? <p className="notice">The new PDF of the last change is still being sent or read. It can be checked after that.</p> : !saved && <p className="notice">A change to these notes is waiting for checking. Sending again replaces it.</p>)}
      {(n.text_status === "preparing" || !!waiting?.file) && <StillPreparing note={n.id} />}
      {last?.status === "sent_back" && <p className="notice">{`The last change was sent back: ${last.review_note ?? ""}`}</p>}
      {n.review_note && <p className="notice">{`Reviewer’s note: ${n.review_note}`}</p>}
      {(free?.length ?? 0) > 0 && <p className="notice">{n.status === "published" ? "These notes are in the free preview. If you hide or delete them, choose others under Free preview." : "These notes are chosen for the free preview but students cannot see them now. Choose others under Free preview."}</p>}
      <FileLifecycle id={n.id} title={n.title} status={n.status} textStatus={n.text_status} textError={n.text_error} canEdit={canEdit} />
      {url && <div><a className="btn-ghost" style={{ display: "inline-grid", placeItems: "center" }} href={url} target="_blank" rel="noreferrer">Open the PDF</a></div>}
      {canEdit && ["draft", "published", "hidden"].includes(n.status) && <section><h3 style={{ marginBottom: 12 }}>Edit, replace or move</h3><NoteForm key={JSON.stringify(waiting) + n.title + n.kind + n.topic_id + n.status} topics={topics} kinds={NOTE_KIND} now={{ id: n.id, title: waiting?.title ?? n.title, kind: waiting?.kind ?? (n.kind as NoteKind), topic: waiting?.topic_id ?? n.topic_id, live: n.status !== "draft" }} /></section>}
    </div>
  );
}

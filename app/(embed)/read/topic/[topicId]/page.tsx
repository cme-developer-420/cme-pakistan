import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { PdfViewer } from "@/components/PdfViewer";
import { LockedLink } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog, NOTE_KIND } from "@/lib/student/catalog";
import { createClient } from "@/lib/supabase/server";
import { openNote, stoppedAt } from "@/lib/student/reader";

export const dynamic = "force-dynamic";

/** Notes panel for Tutor mode: one topic, one kind (master | revision). Same access rules as the reader. */
export default async function TopicNotesPanel({ params, searchParams }: { params: Promise<{ topicId: string }>; searchParams: Promise<{ kind?: string; item?: string }> }) {
  const { topicId } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(topicId)) notFound();
  const viewer = await requireViewer();
  const kind = sp.kind === "revision" ? "revision" : "master";
  const items = (await getCatalog()).notes.filter((n) => n.topic_id === topicId && n.kind === kind);
  if (!items.length) return <p className="empty">{`No ${NOTE_KIND[kind]} are published for this topic.`}</p>;
  const pick = items.find((i) => i.id === sp.item) ?? items.find((i) => !i.locked) ?? items[0];
  const [r, start, marks] = pick.locked ? [null, null, null] : await Promise.all([openNote(pick.id), stoppedAt(pick.id),
    (await createClient()).from("highlights").select("selected_text").eq("note_id", pick.id).order("created_at", { ascending: false }).limit(200)]); // RLS: this student's own
  return (
    <>
      {items.length > 1 && (
        <nav className="embed-tabs" aria-label="Files">{items.map((i) => (
          <Link key={i.id} href={`?kind=${kind}&embed=1&item=${i.id}`} className="chip" aria-selected={i.id === pick.id}>{i.title}{i.locked && <Icon name="lock" size={13} />}</Link>))}</nav>)}
      {!r || r.state !== "open"
        ? <div className="empty"><p><b>{pick.title}</b></p><p>{`${NOTE_KIND[kind]} are part of the paid plans.`}</p><LockedLink label="See plans" /></div>
        : <PdfViewer key={pick.id} file={r.file} aiLocked={viewer.plan === "free"} source={`${viewer.preview ? "review" : "note"}:${pick.id}`} start={start} saved={(marks?.data ?? []).map((h) => h.selected_text)} compact />}
    </>
  );
}

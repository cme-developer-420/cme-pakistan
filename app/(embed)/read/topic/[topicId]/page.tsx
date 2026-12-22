import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { PdfViewer } from "@/components/PdfViewer";
import { LockedLink } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { openChapterForTopic, openNote, topicItems } from "@/lib/student/reader";

export const dynamic = "force-dynamic";

/** Notes panel for Tutor mode: one topic, one kind (lecture | textbook). Same access rules as the reader. */
export default async function TopicNotesPanel({ params, searchParams }: { params: Promise<{ topicId: string }>; searchParams: Promise<{ kind?: string; item?: string }> }) {
  const { topicId } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(topicId)) notFound();
  const viewer = await requireViewer();
  const kind = sp.kind === "textbook" ? "textbook" : "lecture";
  const items = await topicItems(topicId, kind);
  if (!items.length) return <p className="empty">{kind === "textbook" ? "No textbook notes are published for this topic yet." : "No lecture notes are published for this topic yet."}</p>;
  const pick = items.find((i) => i.id === sp.item) ?? items.find((i) => !i.locked) ?? items[0];
  const r = pick.locked ? null : kind === "textbook" ? await openChapterForTopic(viewer, pick.id, topicId) : await openNote(pick.id);
  return (
    <>
      {items.length > 1 && (
        <nav className="embed-tabs" aria-label="Files">{items.map((i) => (
          <Link key={i.id} href={`?kind=${kind}&embed=1&item=${i.id}`} className="chip" aria-selected={i.id === pick.id}>{i.title}{i.locked && <Icon name="lock" size={13} />}</Link>))}</nav>)}
      {!r || r.state !== "open"
        ? <div className="empty"><p><b>{pick.title}</b></p><p>{kind === "textbook" ? "Textbook notes" : "These notes"} are part of the paid plans.</p><LockedLink label="See plans" /></div>
        : <PdfViewer key={r.url} url={r.url} pageFrom={r.pageFrom} aiLocked={viewer.plan === "free"} source={kind === "textbook" ? `chapter:${pick.id}:${topicId}` : `note:${pick.id}`} compact />}
    </>
  );
}

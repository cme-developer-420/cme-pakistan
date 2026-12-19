import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { openChapterForTopic } from "@/lib/student/reader";
import { bumpActivity } from "@/lib/student/progress-write";
import { ReaderShell } from "../../ReaderShell";

export const dynamic = "force-dynamic";

/** Textbook notes are always read for one topic: /read/chapter/<chapter>?topic=<topic>. */
export default async function ReadChapter({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ topic?: string }> }) {
  const { id } = await params; const { topic } = await searchParams;
  const viewer = await requireViewer();
  const r = await openChapterForTopic(viewer, id, topic ?? "");
  if (r.state === "missing") notFound();
  if (r.state === "open") await bumpActivity(viewer.id, "notes_opened");
  return <ReaderShell r={r} aiLocked={viewer.plan === "free"} back={topic ? `/topic/${topic}` : null} source={`chapter:${id}:${topic}`} />;
}

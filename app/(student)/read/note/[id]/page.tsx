import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { openNote } from "@/lib/student/reader";
import { bumpActivity } from "@/lib/student/progress-write";
import { ReaderShell } from "../../ReaderShell";

export const dynamic = "force-dynamic";

export default async function ReadNote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const r = await openNote(id);
  if (r.state === "missing") notFound();
  if (r.state === "open") await bumpActivity(viewer.id, "notes_opened");
  return <ReaderShell r={r} aiLocked={viewer.plan === "free"} back={r.state === "open" && r.topicId ? `/topic/${r.topicId}` : null} source={`note:${id}`} />;
}

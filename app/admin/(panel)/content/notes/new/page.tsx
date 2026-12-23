import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { NOTE_KIND } from "@/lib/student/catalog";
import { NoteForm } from "../../FileForms";

/** Opened from a topic, the topic and the kind are already chosen. */
export default async function NewNote({ searchParams }: { searchParams: Promise<{ topic?: string; kind?: string }> }) {
  await requireAdmin(["author", "superadmin"]);
  const sp = await searchParams, topics = await topicOptions(), kind = sp.kind === "master" || sp.kind === "revision" ? sp.kind : undefined;
  return (<><h2 style={{ fontSize: 22, marginBottom: 12 }}>{kind ? `Add ${NOTE_KIND[kind]}` : "Add notes"}</h2><NoteForm topics={topics} kinds={NOTE_KIND} now={{ kind, topic: topics.find((t) => t.id === sp.topic)?.id }} /></>);
}

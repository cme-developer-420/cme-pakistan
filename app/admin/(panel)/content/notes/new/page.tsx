import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { NoteForm } from "../../FileForms";

export default async function NewNote() {
  await requireAdmin(["author", "superadmin"]);
  return (<><h2 style={{ fontSize: 22, marginBottom: 12 }}>Add notes</h2><NoteForm topics={(await topicOptions()).map((t) => t.label)} /></>);
}

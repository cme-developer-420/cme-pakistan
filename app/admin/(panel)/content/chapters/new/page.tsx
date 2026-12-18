import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { ChapterForm } from "../../FileForms";

export default async function NewChapter() {
  await requireAdmin(["author", "superadmin"]);
  return (<><h2 style={{ fontSize: 22, marginBottom: 12 }}>Add a textbook chapter</h2><ChapterForm topics={(await topicOptions()).map((t) => t.label)} /></>);
}

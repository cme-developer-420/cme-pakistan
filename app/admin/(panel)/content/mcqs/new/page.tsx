import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { McqForm } from "../McqForm";

export default async function NewMcq() {
  await requireAdmin(["author", "superadmin"]);
  const topics = (await topicOptions()).map((t) => t.label);
  return (
    <>
      <h2 style={{ fontSize: 22, marginBottom: 12 }}>Add a question</h2>
      {topics.length === 0 && <p className="notice">Add a topic first (Structure &amp; topics), then come back.</p>}
      <McqForm topics={topics} />
    </>
  );
}

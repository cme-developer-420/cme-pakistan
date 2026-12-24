import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { ImportForm } from "./ImportForm";
import { WordForm } from "./WordForm";

export const maxDuration = 120; // a long document with many pictures

/** Opened from a topic, the topic is already chosen. */
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  await requireAdmin(["author", "superadmin"]);
  const topics = await topicOptions(), at = (await searchParams).topic;
  return (
    <div className="stack"><div><Link href="/admin/content/mcqs" className="back-link"><Icon name="back" size={16} /> All questions</Link><h2 style={{ fontSize: 22 }}>Import questions</h2></div>
      <WordForm topics={topics} topic={topics.find((t) => t.id === at)?.id} />
      <details className="card nodes-like"><summary><b>From Excel or CSV instead</b></summary><ImportForm /></details>
    </div>);
}

import { requireAdmin } from "@/lib/auth/admin";
import { CARD_KINDS, sourceOptions } from "@/lib/admin/cards";
import { topicOptions } from "@/lib/admin/hierarchy";
import { CardForm } from "../CardForms";

/** Opened from a topic, the topic is already chosen. */
export default async function NewCard({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  await requireAdmin(["author", "superadmin"]);
  const [topics, sources] = await Promise.all([topicOptions(), sourceOptions()]), at = (await searchParams).topic;
  return <div className="stack"><h2>Add a flashcard</h2><CardForm topics={topics} topic={topics.find((t) => t.id === at)?.id} sources={sources} kinds={CARD_KINDS} /></div>;
}

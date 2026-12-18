import { createAdminClient } from "@/lib/supabase/admin";

export type TopicOption = { id: string; label: string };

/** All topics with a readable path: "Block A › Foundation › Physiology › Topic". */
export async function topicOptions(): Promise<TopicOption[]> {
  const db = createAdminClient();
  const { data } = await db.from("topics")
    .select("id, title, status, subjects(title, position, modules(title, position, blocks(title, position)))")
    .neq("status", "hidden").limit(5000);
  type Row = { id: string; title: string; subjects: { title: string; modules: { title: string; blocks: { title: string } } } };
  return ((data ?? []) as unknown as Row[]).map((t) => ({
    id: t.id,
    label: `${t.subjects.modules.blocks.title} › ${t.subjects.modules.title} › ${t.subjects.title} › ${t.title}`,
  })).sort((a, b) => a.label.localeCompare(b.label));
}

export const slug = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "file";

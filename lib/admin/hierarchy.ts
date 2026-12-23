import { createAdminClient } from "@/lib/supabase/admin";

export type TopicOption = { id: string; title: string; group: string; label: string; hidden: boolean };

/** All topics in curriculum order with a readable path: "Block A › Foundation › Physiology › Topic". Hidden topics are listed too, so notes and questions can be prepared before students see them. */
export async function topicOptions(): Promise<TopicOption[]> {
  type Up = { title: string; position: number };
  type Row = { id: string; title: string; position: number; status: string; subjects: Up & { modules: Up & { blocks: Up } } };
  const { data } = await createAdminClient().from("topics")
    .select("id, title, position, status, subjects(title, position, modules(title, position, blocks(title, position)))").limit(5000);
  const up = (t: Row): Up[] => [t.subjects.modules.blocks, t.subjects.modules, t.subjects, t];
  return ((data ?? []) as unknown as Row[]).sort((a, b) => { const x = up(a), y = up(b), i = x.findIndex((u, k) => u.title !== y[k].title); return i < 0 ? 0 : x[i].position - y[i].position || x[i].title.localeCompare(y[i].title); })
    .map((t) => { const path = up(t).map((u) => u.title); return { id: t.id, title: t.title, group: path.slice(0, 3).join(" › "), label: path.join(" › "), hidden: t.status === "hidden" }; });
}

export const slug = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "file";

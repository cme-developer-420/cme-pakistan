import { getCatalog } from "@/lib/student/catalog";
import { planTopics } from "@/lib/student/planner";
import type { PlanTree } from "./PlanForm";

/** The tree of the plan form. Topics keep the planning order (weak first), so the preview matches what is saved. */
export async function planTree(): Promise<PlanTree> {
  const [cat, order] = await Promise.all([getCatalog(), planTopics()]), title = new Map(cat.topics.map((t) => [t.id, t.title]));
  return { blocks: cat.blocks.map((b) => ({ id: b.id, title: b.title })), modules: cat.modules.map((m) => ({ id: m.id, title: m.title, parent: m.block_id })), subjects: cat.subjects.map((s) => ({ id: s.id, title: s.title, parent: s.module_id })),
    topics: order.map((t) => ({ id: t.id, title: title.get(t.id)!, parent: t.subject, weak: t.weak })) };
}

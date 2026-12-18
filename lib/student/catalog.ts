import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Topic = { id: string; title: string; position: number; subject_id: string; learning_objectives: string[] };
export type Subject = { id: string; title: string; position: number; module_id: string };
export type Module = { id: string; title: string; position: number; block_id: string };
export type Block = { id: string; title: string; position: number };
export type Counts = { mcqs: number; lectures: number; textbooks: number };

const by = <T extends { position: number; title: string }>(a: T[]) => [...a].sort((x, y) => x.position - y.position || x.title.localeCompare(y.title));

/** Whole 1st-year tree (small: a few hundred rows) read through RLS as the signed-in student. */
export const getCatalog = cache(async () => {
  const sb = await createClient();
  const [b, m, s, t, c] = await Promise.all([
    sb.from("blocks").select("id,title,position"), sb.from("modules").select("id,title,position,block_id"),
    sb.from("subjects").select("id,title,position,module_id"),
    sb.from("topics").select("id,title,position,subject_id,learning_objectives").limit(5000),
    sb.rpc("catalog_counts"),
  ]);
  const counts = new Map<string, Counts>(((c.data ?? []) as { topic_id: string; mcqs: number; lectures: number; textbooks: number }[])
    .map((r) => [r.topic_id, { mcqs: r.mcqs, lectures: r.lectures, textbooks: r.textbooks }]));
  return {
    blocks: by((b.data ?? []) as Block[]), modules: by((m.data ?? []) as Module[]), subjects: by((s.data ?? []) as Subject[]),
    topics: by((t.data ?? []) as Topic[]), counts,
    countOf: (id: string): Counts => counts.get(id) ?? { mcqs: 0, lectures: 0, textbooks: 0 },
  };
});
export type Catalog = Awaited<ReturnType<typeof getCatalog>>;

export const subjectTotals = (cat: Catalog, subjectId: string) => {
  const ts = cat.topics.filter((t) => t.subject_id === subjectId);
  return ts.reduce((a, t) => { const c = cat.countOf(t.id); return { topics: a.topics + 1, mcqs: a.mcqs + c.mcqs }; }, { topics: 0, mcqs: 0 });
};

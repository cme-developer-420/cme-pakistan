import type { Block, Catalog, Module, Subject, Topic } from "@/lib/student/catalog";
import { topicState, type ProgressRows } from "@/lib/student/progress";

export type ScopeParams = { block?: string; module?: string; subject?: string; topic?: string };
export type Scope = { block?: Block; mod?: Module; subject?: Subject; topic?: Topic };

/** Where the student stands in the tree: the deepest id given decides, its parents are filled in. Unknown ids are ignored. */
export function scopeOf(cat: Catalog, p: ScopeParams): Scope {
  const topic = cat.topics.find((t) => t.id === p.topic);
  const subject = cat.subjects.find((s) => s.id === (topic?.subject_id ?? p.subject));
  const mod = cat.modules.find((m) => m.id === (subject?.module_id ?? p.module));
  const block = cat.blocks.find((b) => b.id === (mod?.block_id ?? p.block));
  return { block, mod, subject, topic };
}

/** Topic ids inside a block, module or subject. */
export function idsIn(cat: Catalog, at: { block?: string; module?: string; subject?: string }): string[] {
  const mods = at.module ? [at.module] : cat.modules.filter((m) => m.block_id === at.block).map((m) => m.id);
  const subs = at.subject ? [at.subject] : cat.subjects.filter((s) => mods.includes(s.module_id)).map((s) => s.id);
  return cat.topics.filter((t) => subs.includes(t.subject_id)).map((t) => t.id);
}

/** Counts and progress of a set of topics. `pct` is topics done; `mcqPct` is MCQs tried out of those published. */
export function summary(cat: Catalog, rows: ProgressRows, ids: string[]) {
  let mcqs = 0, notes = 0, tried = 0, done = 0, doing = 0;
  for (const id of ids) {
    const c = cat.countOf(id), st = topicState(cat, rows, id);
    mcqs += c.mcqs; notes += c.notes; tried += Math.min(c.mcqs, rows.get(id)?.mcqs_attempted ?? 0);
    if (st === "done") done++; else if (st === "in_progress") doing++;
  }
  const part = (a: number, b: number) => (b ? (a > 0 ? Math.max(1, Math.round((a / b) * 100)) : 0) : 0);
  return { topics: ids.length, mcqs, notes, tried, done, doing, todo: ids.length - done - doing, pct: part(done, ids.length), mcqPct: part(tried, mcqs) };
}

/** The plate that stands for a block: the one of its first module. */
export const blockPlate = (cat: Catalog, blockId: string) => cat.modules.find((m) => m.block_id === blockId)?.title ?? "Minors";
export const modulesOf = (cat: Catalog, blockId: string) => cat.modules.filter((m) => m.block_id === blockId);
/** Topics in curriculum order: block, module, subject, position. */
export const inOrder = (cat: Catalog) => cat.blocks.flatMap((b) => modulesOf(cat, b.id)).flatMap((m) => cat.subjects.filter((s) => s.module_id === m.id)).flatMap((s) => cat.topics.filter((t) => t.subject_id === s.id));

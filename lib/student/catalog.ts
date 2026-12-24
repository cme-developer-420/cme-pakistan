import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth/session";
import { isTestTitle, seesTest } from "@/lib/student/test-content";

export type Topic = { id: string; title: string; position: number; subject_id: string; learning_objectives: string[] };
export type Subject = { id: string; title: string; position: number; module_id: string };
export type Module = { id: string; title: string; position: number; block_id: string };
export type Block = { id: string; title: string; position: number };
/** The two kinds of notes (Faizan, 23 Dec 2026). */
export const NOTE_KIND = { master: "Master Notes", revision: "Revision Notes" } as const;
export type NoteKind = keyof typeof NOTE_KIND;
export type NoteItem = { kind: NoteKind; id: string; title: string; topic_id: string; locked: boolean };
/** Master Notes drive "topic completed"; `notes` is what the student sees listed on the topic (both kinds). */
export type Counts = { mcqs: number; masters: number; notes: number };

const by = <T extends { position: number; title: string }>(a: T[]) => [...a].sort((x, y) => x.position - y.position || x.title.localeCompare(y.title));

/**
 * Whole 1st-year tree (small: a few hundred rows) read through RLS as the signed-in student, plus every published note.
 * The ONE source for MCQ and note counts: every page counts from here, so the same thing never shows two numbers.
 */
export const getCatalog = cache(async () => {
  // Asked side by side with the access check, never answered without it: a refused viewer throws here and nothing is returned.
  const sb = await createClient(), [viewer, b, m, s, t, c, n] = await Promise.all([
    requireViewer(),
    sb.from("blocks").select("id,title,position"), sb.from("modules").select("id,title,position,block_id"),
    sb.from("subjects").select("id,title,position,module_id"),
    sb.from("topics").select("id,title,position,subject_id,learning_objectives").limit(5000),
    sb.rpc("catalog_counts"), sb.rpc("notes_catalog"),
  ]);
  const show = (x: { title: string }) => seesTest(viewer.email) || !isTestTitle(x.title);
  const notes = ((n.data ?? []) as NoteItem[]).filter(show);
  const counts = new Map<string, Counts>(((c.data ?? []) as { topic_id: string; mcqs: number; masters: number }[])
    .map((r) => [r.topic_id, { mcqs: r.mcqs, masters: r.masters, notes: 0 }]));
  for (const x of notes) { const k = counts.get(x.topic_id); if (k) k.notes++; }
  // Hiding a block, module or subject hides everything under it, so no total counts what no page shows.
  // Every list is in curriculum order (block, module, subject, topic), so the same things stand in the same order on every screen.
  const inside = <T extends { position: number; title: string }>(rows: T[], up: { id: string }[], key: keyof T) => { const of = Map.groupBy(rows, (x) => x[key] as string); return up.flatMap((u) => by(of.get(u.id) ?? [])); };
  const blocks = by((b.data ?? []) as Block[]), modules = inside((m.data ?? []) as Module[], blocks, "block_id"), subjects = inside((s.data ?? []) as Subject[], modules, "module_id");
  return {
    blocks, modules, subjects, topics: inside(((t.data ?? []) as Topic[]).filter(show), subjects, "subject_id"), notes,
    countOf: (id: string): Counts => counts.get(id) ?? { mcqs: 0, masters: 0, notes: 0 },
  };
});
export type Catalog = Awaited<ReturnType<typeof getCatalog>>;

export const subjectTotals = (cat: Catalog, subjectId: string) => {
  const ts = cat.topics.filter((t) => t.subject_id === subjectId);
  return ts.reduce((a, t) => { const c = cat.countOf(t.id); return { topics: a.topics + 1, mcqs: a.mcqs + c.mcqs, notes: a.notes + c.notes }; }, { topics: 0, mcqs: 0, notes: 0 });
};

/** Block, module and subject of a topic. */
export const placeOf = (cat: Catalog, topicId: string | null) => {
  const topic = cat.topics.find((t) => t.id === topicId);
  const subject = topic && cat.subjects.find((s) => s.id === topic.subject_id);
  const mod = subject && cat.modules.find((m) => m.id === subject.module_id);
  const block = mod && cat.blocks.find((b) => b.id === mod.block_id);
  return topic && subject && mod && block ? { topic, subject, mod, block } : null;
};

/** Module, subject and topic names for a set of questions. */
export const placesOf = (cat: Catalog, topicIds: string[]) => Object.fromEntries([...new Set(topicIds)].flatMap((id) => { const p = placeOf(cat, id); return p ? [[id, { mod: p.mod.title, subject: p.subject.title, topic: p.topic.title }]] : []; }));

export const plural = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
/** "8 MCQs, 3 notes"; whatever is missing is left out, never shown as 0. */
export const countLine = (c: { mcqs: number; notes: number }) => [c.mcqs && plural(c.mcqs, "MCQ"), c.notes && plural(c.notes, "note")].filter(Boolean).join(", ");

/** Topics with something this plan can open; null on the paid plans (everything). Free: RLS returns only the preview. */
export const getOpenTopics = cache(async (): Promise<Set<string> | null> => {
  if ((await requireViewer()).plan !== "free") return null;
  const [cat, { data }] = await Promise.all([getCatalog(), (await createClient()).from("mcqs").select("topic_id").limit(100)]);
  return new Set([...(data ?? []).map((m) => m.topic_id as string), ...cat.notes.filter((n) => !n.locked).map((n) => n.topic_id)]);
});

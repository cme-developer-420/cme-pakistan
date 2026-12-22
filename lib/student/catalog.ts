import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth/session";
import { isTestTitle, seesTest } from "@/lib/student/test-content";

export type Topic = { id: string; title: string; position: number; subject_id: string; learning_objectives: string[] };
export type Subject = { id: string; title: string; position: number; module_id: string };
export type Module = { id: string; title: string; position: number; block_id: string };
export type Block = { id: string; title: string; position: number };
export type NoteItem = { kind: "lecture" | "textbook" | "revision"; id: string; title: string; topic_id: string | null; locked: boolean };
/** lectures/textbooks drive "topic completed"; `notes` is what the student sees listed on the topic (all three kinds). */
export type Counts = { mcqs: number; lectures: number; textbooks: number; notes: number };

const by = <T extends { position: number; title: string }>(a: T[]) => [...a].sort((x, y) => x.position - y.position || x.title.localeCompare(y.title));

/**
 * Whole 1st-year tree (small: a few hundred rows) read through RLS as the signed-in student, plus every published note.
 * The ONE source for MCQ and note counts: every page counts from here, so the same thing never shows two numbers.
 */
export const getCatalog = cache(async () => {
  const [sb, viewer] = await Promise.all([createClient(), requireViewer()]);
  const [b, m, s, t, c, n] = await Promise.all([
    sb.from("blocks").select("id,title,position"), sb.from("modules").select("id,title,position,block_id"),
    sb.from("subjects").select("id,title,position,module_id"),
    sb.from("topics").select("id,title,position,subject_id,learning_objectives").limit(5000),
    sb.rpc("catalog_counts"), sb.rpc("notes_catalog"),
  ]);
  const show = (x: { title: string }) => seesTest(viewer.email) || !isTestTitle(x.title);
  const notes = ((n.data ?? []) as NoteItem[]).filter(show);
  const counts = new Map<string, Counts>(((c.data ?? []) as { topic_id: string; mcqs: number; lectures: number; textbooks: number }[])
    .map((r) => [r.topic_id, { mcqs: r.mcqs, lectures: r.lectures, textbooks: r.textbooks, notes: 0 }]));
  for (const x of notes) { const k = x.topic_id && counts.get(x.topic_id); if (k) k.notes++; }
  return {
    blocks: by((b.data ?? []) as Block[]), modules: by((m.data ?? []) as Module[]), subjects: by((s.data ?? []) as Subject[]),
    topics: by(((t.data ?? []) as Topic[]).filter(show)), notes,
    countOf: (id: string): Counts => counts.get(id) ?? { mcqs: 0, lectures: 0, textbooks: 0, notes: 0 },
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
  const [viewer, cat] = await Promise.all([requireViewer(), getCatalog()]);
  if (viewer.plan !== "free") return null;
  const { data } = await (await createClient()).from("mcqs").select("topic_id").limit(100);
  return new Set([...(data ?? []).map((m) => m.topic_id as string), ...cat.notes.filter((n) => !n.locked && n.topic_id).map((n) => n.topic_id!)]);
});

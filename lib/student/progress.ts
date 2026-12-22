import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { addDays, pktDate } from "@/lib/time";
import { getCatalog, type Catalog } from "@/lib/student/catalog";

export type TopicState = "not_started" | "in_progress" | "done";
export type ProgressRows = Map<string, Row>;
type Row = { topic_id: string; notes_done: boolean; mcqs_done: boolean; mcqs_attempted: number; attempts_total: number; attempts_correct: number; completed_at: string | null };

export const getProgressRows = cache(async (): Promise<Map<string, Row>> => {
  const [sb, cat] = await Promise.all([createClient(), getCatalog()]);
  const shown = new Set(cat.topics.map((t) => t.id));
  const { data } = await sb.from("topic_progress").select("topic_id,notes_done,mcqs_done,mcqs_attempted,attempts_total,attempts_correct,completed_at").limit(5000);
  return new Map(((data ?? []) as Row[]).filter((r) => shown.has(r.topic_id)).map((r) => [r.topic_id, r]));
});

/**
 * Topic completed = notes AND MCQs both done. A resource type that does not exist for the topic yet
 * ("coming soon") cannot block completion; a topic with nothing published can never be completed.
 */
export function topicState(cat: Catalog, rows: Map<string, Row>, topicId: string): TopicState {
  const r = rows.get(topicId), c = cat.countOf(topicId);
  const hasNotes = c.lectures + c.textbooks > 0, hasMcqs = c.mcqs > 0;
  if (!hasNotes && !hasMcqs) return "not_started";
  const notesOk = !hasNotes || !!r?.notes_done, mcqsOk = !hasMcqs || !!r?.mcqs_done;
  if (notesOk && mcqsOk && r) return "done";
  return r && (r.notes_done || r.mcqs_attempted > 0) ? "in_progress" : "not_started";
}

export function rollup(cat: Catalog, rows: Map<string, Row>, topicIds: string[]) {
  const total = topicIds.length;
  const done = topicIds.filter((id) => topicState(cat, rows, id) === "done").length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export const trackerTree = (cat: Catalog, rows: Map<string, Row>) => {
  const topicsOfSubject = (sid: string) => cat.topics.filter((t) => t.subject_id === sid).map((t) => t.id);
  const subjectsOfModule = (mid: string) => cat.subjects.filter((s) => s.module_id === mid);
  const modulesOfBlock = (bid: string) => cat.modules.filter((m) => m.block_id === bid);
  const blocks = cat.blocks.map((b) => {
    const modules = modulesOfBlock(b.id).map((m) => {
      const subjects = subjectsOfModule(m.id).map((s) => ({ ...s, ...rollup(cat, rows, topicsOfSubject(s.id)) }));
      return { ...m, subjects, ...rollup(cat, rows, subjects.flatMap((s) => topicsOfSubject(s.id))) };
    });
    return { ...b, modules, ...rollup(cat, rows, modules.flatMap((m) => m.subjects.flatMap((s) => topicsOfSubject(s.id)))) };
  });
  return { blocks, total: rollup(cat, rows, cat.topics.map((t) => t.id)) };
};

/** Current and best daily streak from PKT dates. Today not yet active does not break yesterday's streak. */
export const getStreak = cache(async () => {
  const sb = await createClient();
  const { data } = await sb.from("daily_activity").select("day,mcqs_answered,notes_opened,notes_done").order("day", { ascending: false }).limit(800);
  const days = new Set((data ?? []).filter((d) => d.mcqs_answered + d.notes_opened + d.notes_done > 0).map((d) => d.day as string));
  return computeStreak(days, pktDate());
});

export function computeStreak(days: Set<string>, today: string) {
  let cur = 0, d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev: string | null = null;
  for (const day of [...days].sort()) { run = prev && addDays(prev, 1) === day ? run + 1 : 1; best = Math.max(best, run); prev = day; }
  const week = Array.from({ length: 7 }, (_, i) => { const day = addDays(today, i - 6); return { day, active: days.has(day) }; });
  return { current: cur, best, week, activeToday: days.has(today) };
}

export const WEAK_MIN_QUESTIONS = 5, WEAK_BELOW_PCT = 60;

/**
 * Basic progress from the precomputed per-topic counters (docs/OPTIMIZATION.md §5 — no attempt scans).
 * A topic is "weak" once at least WEAK_MIN_QUESTIONS distinct questions were tried and under
 * WEAK_BELOW_PCT% of its attempts are right.
 */
export function attemptStats(rows: Map<string, Row>) {
  const topics = [...rows.values()].filter((r) => r.attempts_total > 0)
    .map((r) => ({ topicId: r.topic_id, n: r.mcqs_attempted, total: r.attempts_total, right: r.attempts_correct, pct: Math.round((r.attempts_correct / r.attempts_total) * 100) }));
  const attempts = topics.reduce((a, t) => a + t.total, 0), correct = topics.reduce((a, t) => a + t.right, 0);
  return {
    attempts, correct, wrong: attempts - correct, accuracy: attempts ? Math.round((correct / attempts) * 100) : 0,
    distinct: topics.reduce((a, t) => a + t.n, 0),
    weak: topics.filter((t) => t.n >= WEAK_MIN_QUESTIONS && t.pct < WEAK_BELOW_PCT).sort((a, b) => a.pct - b.pct),
    topics,
  };
}

export const getTodayActivity = cache(async () => {
  const sb = await createClient();
  const { data } = await sb.from("daily_activity").select("mcqs_answered,notes_opened,notes_done").eq("day", pktDate()).maybeSingle();
  return data ?? { mcqs_answered: 0, notes_opened: 0, notes_done: 0 };
});

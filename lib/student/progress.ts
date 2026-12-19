import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { addDays, pktDate } from "@/lib/time";
import type { Catalog } from "@/lib/student/catalog";

export type TopicState = "not_started" | "in_progress" | "done";
type Row = { topic_id: string; notes_done: boolean; mcqs_done: boolean; mcqs_attempted: number; completed_at: string | null };

export const getProgressRows = cache(async (): Promise<Map<string, Row>> => {
  const sb = await createClient();
  const { data } = await sb.from("topic_progress").select("topic_id,notes_done,mcqs_done,mcqs_attempted,completed_at").limit(5000);
  return new Map(((data ?? []) as Row[]).map((r) => [r.topic_id, r]));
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

type AttemptRow = { mcq_id: string; topic_id: string; is_correct: boolean; assisted: boolean; created_at: string };
export const WEAK_MIN_QUESTIONS = 5, WEAK_BELOW_PCT = 60;

/**
 * Basic progress from the student's own attempts (newest first). Accuracy per topic uses each question's latest
 * attempt; a topic is "weak" once at least WEAK_MIN_QUESTIONS distinct questions were tried and under
 * WEAK_BELOW_PCT% of them are right.
 */
export function aggregateAttempts(rows: AttemptRow[]) {
  const latest = new Map<string, AttemptRow>();
  for (const r of rows) if (!latest.has(r.mcq_id)) latest.set(r.mcq_id, r);
  const byTopic = new Map<string, { n: number; right: number }>();
  for (const r of latest.values()) { const t = byTopic.get(r.topic_id) ?? { n: 0, right: 0 }; t.n++; if (r.is_correct) t.right++; byTopic.set(r.topic_id, t); }
  const topics = [...byTopic].map(([topicId, t]) => ({ topicId, n: t.n, right: t.right, pct: Math.round((t.right / t.n) * 100) }));
  const correct = rows.filter((r) => r.is_correct).length;
  return {
    attempts: rows.length, correct, wrong: rows.length - correct, assisted: rows.filter((r) => r.assisted).length,
    accuracy: rows.length ? Math.round((correct / rows.length) * 100) : 0, distinct: latest.size,
    weak: topics.filter((t) => t.n >= WEAK_MIN_QUESTIONS && t.pct < WEAK_BELOW_PCT).sort((a, b) => a.pct - b.pct),
    topics,
  };
}

export const getAttemptStats = cache(async () => {
  const sb = await createClient();
  const [{ data }, { data: today }] = await Promise.all([
    sb.from("attempts").select("mcq_id,topic_id,is_correct,assisted,created_at").order("created_at", { ascending: false }).limit(20000),
    sb.from("daily_activity").select("mcqs_answered,notes_opened,notes_done").eq("day", pktDate()).maybeSingle(),
  ]);
  return { ...aggregateAttempts((data ?? []) as AttemptRow[]), today: today ?? { mcqs_answered: 0, notes_opened: 0, notes_done: 0 } };
});

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { addDays, pktDate } from "@/lib/time";
import { getCatalog, type Catalog } from "@/lib/student/catalog";

export type TopicState = "not_started" | "in_progress" | "done";
export type ProgressRows = Map<string, Row>;
type Row = { topic_id: string; notes_done: boolean; mcqs_done: boolean; mcqs_attempted: number; attempts_total: number; attempts_correct: number; completed_at: string | null };

export const getProgressRows = cache(async (): Promise<Map<string, Row>> => {
  const sb = await createClient();
  const [cat, { data }] = await Promise.all([getCatalog(), sb.from("topic_progress").select("topic_id,notes_done,mcqs_done,mcqs_attempted,attempts_total,attempts_correct,completed_at").limit(5000)]);
  const shown = new Set(cat.topics.map((t) => t.id));
  return new Map(((data ?? []) as Row[]).filter((r) => shown.has(r.topic_id)).map((r) => [r.topic_id, r]));
});

/**
 * Topic completed = notes AND MCQs both done. A resource type that does not exist for the topic yet
 * ("coming soon") cannot block completion; a topic with nothing published can never be completed.
 */
export function topicState(cat: Catalog, rows: Map<string, Row>, topicId: string): TopicState {
  const r = rows.get(topicId), c = cat.countOf(topicId);
  const hasNotes = c.masters > 0, hasMcqs = c.mcqs > 0;
  if (!hasNotes && !hasMcqs) return "not_started";
  const notesOk = !hasNotes || !!r?.notes_done, mcqsOk = !hasMcqs || !!r?.mcqs_done;
  if (notesOk && mcqsOk && r) return "done";
  return r && (r.notes_done || r.mcqs_attempted > 0) ? "in_progress" : "not_started";
}

/** Share in whole percent. A little is never shown as 0, and not quite everything is never shown as 100. */
export const pctOf = (a: number, b: number) => (!b || a <= 0 ? 0 : a >= b ? 100 : Math.min(99, Math.max(1, Math.round((a / b) * 100))));

export type AnswerDay = { day: string; topic_id: string; answered: number; correct: number; seconds: number };

/**
 * Every answered question of this student, per day and topic (counted by the database with each answer, migration 0022).
 * Today's questions, accuracy by day, study time and the streak all come from here, so they can never disagree.
 */
export const getAnswerDays = cache(async (): Promise<AnswerDay[]> => {
  const sb = await createClient(), rows = async () => {
    for (let at = 0, all: AnswerDay[] = []; ; at += 1000) {
      const { data, error } = await sb.from("answer_days").select("day,topic_id,answered,correct,seconds").order("day", { ascending: false }).order("topic_id").range(at, at + 999);
      if (error) throw new Error(`Could not load your answers: ${error.message}`);
      all = [...all, ...(data as AnswerDay[])];
      if (data.length < 1000) return all;
    }
  };
  const [cat, all] = await Promise.all([getCatalog(), rows()]), shown = new Set(cat.topics.map((t) => t.id));
  return all.filter((r) => shown.has(r.topic_id));
});

/** The answers of some days added up. `pct` is null when nothing was answered. */
export function answersOn(rows: AnswerDay[], days: string[]) {
  const at = rows.filter((r) => days.includes(r.day)), sum = (k: "answered" | "correct" | "seconds") => at.reduce((n, r) => n + r[k], 0);
  const answered = sum("answered"), correct = sum("correct");
  return { answered, correct, seconds: sum("seconds"), pct: answered ? Math.round((correct / answered) * 100) : null };
}

/** Current and best daily streak from PKT dates: a day counts with an answer or a note. Today not yet active does not break yesterday's streak. */
export const getStreak = cache(async () => {
  const sb = await createClient();
  const [answers, { data }] = await Promise.all([getAnswerDays(), sb.from("daily_activity").select("day").or("notes_opened.gt.0,notes_done.gt.0").order("day", { ascending: false }).limit(800)]);
  return computeStreak(new Set([...answers.map((r) => r.day), ...(data ?? []).map((d) => d.day as string)]), pktDate());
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

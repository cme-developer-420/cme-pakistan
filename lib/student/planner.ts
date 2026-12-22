import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";
import type { DayType, PlanItem } from "@/lib/student/plan-days";
import { attemptStats, getProgressRows } from "@/lib/student/progress";
import { inOrder } from "@/lib/student/scope";

export type Plan = { id: string; label: string; starts_on: string; ends_on: string; day_type: DayType; off_dates: string[]; items: PlanItem[] };

/** The student's one study plan, or null (also while migration 0020 has not been run). */
export const getPlan = cache(async (): Promise<Plan | null> => {
  const { data } = await (await createClient()).from("study_plans").select("id, label, starts_on, ends_on, day_type, off_dates, items:study_plan_items(topic_id, day, position)").maybeSingle();
  if (!data) return null;
  return { ...data, items: [...(data.items as PlanItem[])].sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position) } as Plan;
});

/** Topics in planning order: the student's weak topics first (the locked 5-question rule), then the order of the curriculum. */
export async function planTopics(): Promise<{ id: string; subject: string; weak: boolean }[]> {
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]), weak = new Set(attemptStats(rows).weak.map((w) => w.topicId));
  const all = inOrder(cat).map((t) => ({ id: t.id, subject: t.subject_id, weak: weak.has(t.id) }));
  return [...all.filter((t) => t.weak), ...all.filter((t) => !t.weak)];
}

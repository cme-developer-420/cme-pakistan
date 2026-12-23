"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireViewer, type Viewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalog } from "@/lib/student/catalog";
import { daysBetween, MAX_PLAN_DAYS, spread, type DayType } from "@/lib/student/plan-days";
import { getPlan, planTopics, type Plan } from "@/lib/student/planner";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { addDays, pktDate } from "@/lib/time";

export type PlanInput = { label: string; topics: string[]; days: number; type: DayType; off: string[] };
type Result = { error?: string; gate?: true };
const DAY = /^\d{4}-\d{2}-\d{2}$/, FAILED = "The plan was not saved. Please try again.", YEARLY: Result = { gate: true, error: "The study planner is part of the Yearly plan." };
const isDay = (d: unknown): d is string => typeof d === "string" && DAY.test(d) && !Number.isNaN(Date.parse(d));

async function save(v: Viewer, p: { label: string; start: string; end: string; type: DayType; off: string[] }, ids: string[], keep: { topic_id: string; day: string; position: number }[] = []): Promise<Result> {
  const today = pktDate(), from = p.start > today ? p.start : today, days = daysBetween(from, p.end).filter((d) => !p.off.includes(d));
  const topics = (await planTopics()).filter((t) => ids.includes(t.id));
  if (topics.length && !days.length) return { error: "There are no study days left before the plan ends. Choose a later finish date." };
  const items = topics.length ? spread(topics, days, p.type) : [];
  if (!items) return { error: "One subject per day needs at least one study day for each subject. Add days, or choose several subjects per day." };
  const { error } = await createAdminClient().rpc("save_study_plan", { p_student: v.id, p_label: p.label, p_start: p.start, p_end: p.end, p_type: p.type, p_off: p.off, p_items: [...keep, ...items] });
  if (error) return { error: FAILED };
  revalidatePath("/planner"); return {};
}

/** Creates or replaces the student's one plan. Everything is checked and spread again here; the form's preview is only a preview. */
export async function createPlan(input: PlanInput): Promise<Result> {
  const v = await requireViewer();
  if (v.plan !== "yearly") return YEARLY;
  const label = String(input?.label ?? "").trim().slice(0, 80) || "Study plan", days = Math.trunc(Number(input?.days)), type: DayType = input?.type === "single" ? "single" : "mixed";
  if (!(days >= 1 && days <= MAX_PLAN_DAYS)) return { error: `Choose between 1 and ${MAX_PLAN_DAYS} days.` };
  const known = new Set((await getCatalog()).topics.map((t) => t.id)), ids = [...new Set(Array.isArray(input.topics) ? input.topics : [])].filter((t) => known.has(t));
  if (!ids.length) return { error: "No topics are published in that choice. Choose at least one topic." };
  const start = pktDate(), end = addDays(start, days - 1), off = [...new Set((Array.isArray(input.off) ? input.off : []).filter(isDay))].filter((d) => d >= start && d <= end).sort();
  const r = await save(v, { label, start, end, type, off }, ids);
  if (r.error) return r;
  redirect("/planner");
}

/** Topics that are not done move into the days that are left. What was done, and when, stays as it was. */
async function respread(v: Viewer, plan: Plan | null, off?: string[]): Promise<Result> {
  if (!plan) return { error: FAILED };
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]), done = plan.items.filter((i) => topicState(cat, rows, i.topic_id) === "done"), ids = plan.items.filter((i) => !done.includes(i)).map((i) => i.topic_id);
  return save(v, { label: plan.label, start: plan.starts_on, end: plan.ends_on, type: plan.day_type, off: off ?? plan.off_dates }, ids, done);
}

export async function regeneratePlan(): Promise<Result> {
  const v = await requireViewer();
  return v.plan !== "yearly" ? YEARLY : respread(v, await getPlan());
}

/** A day the student cannot study: it is marked and its topics go to the days that are left. */
export async function skipDay(day: string): Promise<Result> {
  const v = await requireViewer(), plan = await getPlan();
  if (v.plan !== "yearly") return YEARLY;
  if (!plan || !isDay(day) || day < pktDate() || day > plan.ends_on) return { error: "Choose a day of your plan that is still ahead." };
  return respread(v, plan, [...new Set([...plan.off_dates, day])].sort());
}

/** Puts one topic on a day: moves it if the plan has it, adds it if not. */
export async function placeTopic(topic: string, day: string): Promise<Result> {
  const v = await requireViewer(), plan = await getPlan();
  if (v.plan !== "yearly") return YEARLY;
  if (!plan || !isDay(day) || day < pktDate() || day > plan.ends_on || plan.off_dates.includes(day)) return { error: "Choose a study day of your plan that is still ahead." };
  if (!(await getCatalog()).topics.some((t) => t.id === topic)) return { error: "Choose a topic." };
  const position = 1 + Math.max(-1, ...plan.items.filter((i) => i.day === day).map((i) => i.position));
  const { error } = await createAdminClient().from("study_plan_items").upsert({ plan_id: plan.id, topic_id: topic, day, position }, { onConflict: "plan_id,topic_id" });
  revalidatePath("/planner"); return error ? { error: FAILED } : {};
}

export async function removePlan() {
  const v = await requireViewer();
  await createAdminClient().from("study_plans").delete().eq("student_id", v.id);
  revalidatePath("/planner"); redirect("/planner");
}

import { addDays } from "@/lib/time";

/** Pure planning rules, shared by the server and the plan form's preview. */
export type PlanItem = { topic_id: string; day: string; position: number };
export type DayType = "mixed" | "single";
export const MAX_PLAN_DAYS = 365;

export const daysBetween = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to && out.length < MAX_PLAN_DAYS; d = addDays(d, 1)) out.push(d); return out; };

/**
 * Spreads topics evenly over the study days, in the order given (weak topics first, then curriculum order).
 * mixed: subjects take turns. single: every day holds one subject, so it needs at least one day per subject (else null).
 * Nothing here estimates minutes or exam weight: those numbers are not decided yet.
 */
export function spread(topics: { id: string; subject: string }[], days: string[], type: DayType): PlanItem[] | null {
  if (!topics.length || !days.length) return null;
  const groups = [...topics.reduce((m, t) => m.set(t.subject, [...(m.get(t.subject) ?? []), t.id]), new Map<string, string[]>()).values()];
  const even = (ids: string[], on: string[]) => ids.map((topic_id, i) => ({ topic_id, day: on[Math.floor((i * on.length) / ids.length)], position: i }));
  if (type === "mixed") {
    const order: string[] = [];
    for (let i = 0; order.length < topics.length; i++) for (const g of groups) if (g[i]) order.push(g[i]);
    return even(order, days);
  }
  if (groups.length > days.length) return null;
  // one day each, the rest to whichever subject has the most topics per day
  const give = groups.map(() => 1);
  for (let left = days.length - groups.length; left > 0; left--) give[groups.reduce((best, g, i) => (g.length / give[i] > groups[best].length / give[best] ? i : best), 0)]++;
  let at = 0;
  return groups.flatMap((g, i) => { const mine = days.slice(at, at + give[i]); at += give[i]; return even(g, mine); });
}

import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { AGAIN_MINUTES, outcomes, type Memory, type Rating, type Step } from "@/lib/student/fsrs";
import type { Catalog } from "@/lib/student/catalog";
import { idsIn, scopeOf, type ScopeParams } from "@/lib/student/scope";
import { addDays, nowMs, pktDate } from "@/lib/time";

export type CardKind = "qa" | "cloze" | "image" | "compare";
export type CardSet = "due" | "marked" | undefined;
export type Review = { card_id: string; topic_id: string; due_at: string | null; last_at: string | null; first_on: string | null; marked: boolean };

/** Cards this student should see again now. 0 until migration 0020 has been run. */
export async function dueCount(studentId: string): Promise<number> {
  const { count } = await createAdminClient().from("flashcard_reviews").select("card_id, flashcards!inner(status)", { count: "exact", head: true })
    .eq("student_id", studentId).eq("flashcards.status", "published").lte("due_at", new Date(nowMs()).toISOString());
  return count ?? 0;
}

/** Published cards per topic. */
export const cardCounts = cache(async (): Promise<Map<string, number>> => {
  const { data } = await createAdminClient().rpc("flashcard_counts");
  return new Map(((data ?? []) as { topic_id: string; n: number }[]).map((r) => [r.topic_id, r.n]));
});

/** Everything this student has reviewed or marked, on cards that are still published. */
export const myReviews = cache(async (studentId: string): Promise<Review[]> => {
  const db = createAdminClient(), out: Review[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("flashcard_reviews").select("card_id, due_at, last_at, first_on, marked, flashcards!inner(topic_id, status)")
      .eq("student_id", studentId).eq("flashcards.status", "published").order("card_id").range(from, from + 999);
    for (const r of (data ?? []) as unknown as (Omit<Review, "topic_id"> & { flashcards: { topic_id: string } })[]) out.push({ card_id: r.card_id, topic_id: r.flashcards.topic_id, due_at: r.due_at, last_at: r.last_at, first_on: r.first_on, marked: r.marked });
    if ((data?.length ?? 0) < 1000) return out;
  }
});

export type CardTally = { cards: number; seen: number; due: number; fresh: number };
export function tally(counts: Map<string, number>, reviews: Review[], topics: string[], now = nowMs()): CardTally {
  const inside = new Set(topics), mine = reviews.filter((r) => inside.has(r.topic_id));
  const cards = topics.reduce((a, t) => a + (counts.get(t) ?? 0), 0), seen = mine.filter((r) => r.last_at).length;
  return { cards, seen, due: mine.filter((r) => r.due_at && new Date(r.due_at).getTime() <= now).length, fresh: Math.max(0, cards - seen) };
}

/** The topics a study link covers: a topic, subject, module, block, or all of the student's catalogue. */
export const topicsOf = (cat: Catalog, p: ScopeParams) => {
  const s = scopeOf(cat, p);
  return s.topic ? [s.topic.id] : s.block ? idsIn(cat, { block: s.block.id, module: s.mod?.id, subject: s.subject?.id }) : cat.topics.map((t) => t.id);
};

type Row = { id: string; topic_id: string; kind: CardKind; front: string; back: string; image_r2_key: string | null; note_id: string | null; mcq_id: string | null };
type State = { last_at: string | null; memory: Memory | null; marked: boolean };
export type Picked = { row: Row; state: State; steps: Record<Rating, Step> };

/** A card rated "Again" may come back a little early when nothing else is left. */
const EARLY_MS = (AGAIN_MINUTES + 5) * 60_000;
const FIELDS = "id, topic_id, kind, front, back, image_r2_key, note_id, mcq_id";

/** The next card: what is due (longest waiting first), then new cards inside the daily limit, then cards rated Again a moment ago. */
export async function pickCard(studentId: string, topics: string[], set: CardSet, limit: number, skip: string[] = []): Promise<Picked | null> {
  if (!topics.length) return null;
  const db = createAdminClient(), now = nowMs(), inside = new Set(topics), [all, has] = await Promise.all([myReviews(studentId), cardCounts()]), reviews = all.filter((r) => inside.has(r.topic_id) && !skip.includes(r.card_id));
  const due = reviews.filter((r) => r.due_at && (set !== "marked" || r.marked)).sort((a, b) => a.due_at!.localeCompare(b.due_at!));
  const at = (r: Review) => new Date(r.due_at!).getTime();
  let id = due.find((r) => at(r) <= now)?.card_id;
  if (!id && set !== "due") {
    const started = all.filter((r) => r.first_on === pktDate()).length;
    if (started < limit) id = set === "marked" ? reviews.find((r) => r.marked && !r.last_at)?.card_id : await firstNew(db, topics, has, new Set([...reviews.filter((r) => r.last_at).map((r) => r.card_id), ...skip]));
  }
  id ??= due.find((r) => at(r) <= now + EARLY_MS)?.card_id;
  return id ? loadCard(studentId, id) : null;
}

async function firstNew(db: ReturnType<typeof createAdminClient>, topics: string[], has: Map<string, number>, seen: Set<string>): Promise<string | undefined> {
  for (const t of topics) { // curriculum order: finish the new cards of one topic before the next
    if (!has.get(t)) continue;
    const { data } = await db.from("flashcards").select("id").eq("topic_id", t).eq("status", "published").order("published_at").order("id").limit(1000);
    const hit = data?.find((c) => !seen.has(c.id)); if (hit) return hit.id;
  }
}

/** The n-th published card of a topic (from 0), in the order new cards are given out, and how many there are. */
export async function cardAt(topicId: string, n: number): Promise<{ row: Row | null; total: number }> {
  const db = createAdminClient(), of = () => db.from("flashcards");
  const [{ data }, { count }] = await Promise.all([
    of().select(FIELDS).eq("topic_id", topicId).eq("status", "published").order("published_at").order("id").range(n, n),
    of().select("id", { count: "exact", head: true }).eq("topic_id", topicId).eq("status", "published"),
  ]);
  return { row: (data?.[0] as Row | undefined) ?? null, total: count ?? 0 };
}

/** One published card with this student's memory of it. The caller has checked the plan. */
export async function loadCard(studentId: string, id: string): Promise<Picked | null> {
  const db = createAdminClient();
  const [{ data: row }, { data: st }] = await Promise.all([
    db.from("flashcards").select(FIELDS).eq("id", id).eq("status", "published").maybeSingle(),
    db.from("flashcard_reviews").select("stability, difficulty, last_at, marked").eq("student_id", studentId).eq("card_id", id).maybeSingle(),
  ]);
  if (!row) return null;
  const memory = st?.last_at && st.stability && st.difficulty ? { stability: st.stability, difficulty: st.difficulty } : null;
  const days = st?.last_at ? Math.max(0, Math.round((Date.parse(pktDate()) - Date.parse(pktDate(new Date(st.last_at)))) / 864e5)) : 0; // calendar days, Pakistan time
  return { row: row as Row, state: { last_at: st?.last_at ?? null, memory, marked: !!st?.marked }, steps: outcomes(memory, days) };
}

/** Whole days end at Pakistan midnight, so tomorrow's cards are ready in the morning. */
export const dueAt = (step: Step) => (step.days === 0 ? new Date(nowMs() + AGAIN_MINUTES * 60_000) : new Date(`${addDays(pktDate(), step.days)}T00:00:00+05:00`)).toISOString();

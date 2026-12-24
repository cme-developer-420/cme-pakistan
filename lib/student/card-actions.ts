"use server";

import { requireViewer } from "@/lib/auth/session";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalog, placeOf, type Catalog } from "@/lib/student/catalog";
import { cardAt, cardCounts, dueAt, loadCard, myReviews, pickCard, tally, topicsOf, type CardKind, type CardSet, type CardTally, type Picked } from "@/lib/student/cards";
import { PLAN_CONFIG } from "@/lib/plans";
import { AGAIN_MINUTES, type Rating } from "@/lib/student/fsrs";
import type { ScopeParams } from "@/lib/student/scope";
import { nowMs, pktDate } from "@/lib/time";

export type StudyScope = ScopeParams & { set?: CardSet };
export type CardFace = { id: string; kind: CardKind; front: string; back: string; image: string | null; place: string; source: { label: string; href: string } | null };
export type StudyCard = CardFace & { marked: boolean; isNew: boolean; last: string | null; times: Record<Rating, string> };
type Next = { card: StudyCard | null; error?: string };

const UUID = /^[0-9a-f-]{36}$/;
const wait = (d: number) => (d === 0 ? `${AGAIN_MINUTES} min` : d === 1 ? "1 day" : d < 31 ? `${d} days` : d < 365 ? `${Math.round(d / 30.4)} ${Math.round(d / 30.4) === 1 ? "month" : "months"}` : `${(d / 365).toFixed(1).replace(/\.0$/, "")} years`);

async function face(cat: Catalog, r: Picked["row"]): Promise<CardFace | null> {
  const at = placeOf(cat, r.topic_id);
  if (!at) return null; // not in this student's catalogue
  const note = cat.notes.find((n) => n.id === r.note_id && !n.locked);
  const source = r.mcq_id ? { label: "The MCQ behind this card", href: `/qbank/start?mcq=${r.mcq_id}&mode=tutor` }
    : note ? { label: note.title, href: `/read/note/${note.id}` } : null;
  return {
    id: r.id, kind: r.kind, front: r.front, back: r.back, image: r.image_r2_key && r2Configured() ? await r2SignedUrl(r.image_r2_key, 600) : null,
    place: `${at.topic.title}, ${at.subject.title}`, source,
  };
}

async function show(cat: Catalog, p: Picked | null): Promise<StudyCard | null> {
  if (!p) return null;
  const f = await face(cat, p.row);
  return f && { ...f, marked: p.state.marked, isNew: !p.state.last_at, last: p.state.last_at, times: { 1: wait(p.steps[1].days), 2: wait(p.steps[2].days), 3: wait(p.steps[3].days), 4: wait(p.steps[4].days) } };
}

/** The figures of the set, counted again after a rating so the header is right at once. */
const count = async (student: string, cat: Catalog, scope: StudyScope) => { const [has, mine] = await Promise.all([cardCounts(), myReviews(student)]); return tally(has, mine, topicsOf(cat, scope)); };

const pick = async (student: string, cat: Catalog, limit: number, scope: StudyScope, skip: string[]) => show(cat, await pickCard(student, topicsOf(cat, scope), scope.set, limit, skip.filter((x) => UUID.test(x)).slice(0, 50)));

/** One card at a time: the deck itself is never sent, so it cannot be exported. Paid only. */
export async function nextCard(scope: StudyScope, skip: string[] = []): Promise<Next> {
  const v = await requireViewer();
  if (v.plan === "free") return { card: null, error: "Flashcards are part of the paid plans." };
  return { card: await pick(v.id, await getCatalog(), PLAN_CONFIG[v.plan].newCardsDaily, scope, skip) };
}

/** Saves one rating and returns the next card. The database refuses a second copy of the same rating and new cards over the daily limit. */
export async function rateCard(id: string, rating: number, last: string | null, scope: StudyScope, skip: string[] = []): Promise<{ ok: boolean; error?: string; next?: StudyCard | null; tally?: CardTally }> {
  const v = await requireViewer();
  if (v.plan === "free") return { ok: false, error: "Flashcards are part of the paid plans." };
  if (!UUID.test(id) || ![1, 2, 3, 4].includes(rating)) return { ok: false, error: "That rating was not saved." };
  const [p, cat] = await Promise.all([loadCard(v.id, id), getCatalog()]), limit = PLAN_CONFIG[v.plan].newCardsDaily;
  if (!p || !placeOf(cat, p.row.topic_id)) return { ok: false, error: "This card is not available any more." };
  if (p.state.last_at !== last) return { ok: true, next: await pick(v.id, cat, limit, scope, skip) }; // the first of two clicks already counted
  const step = p.steps[rating as Rating];
  const { data, error } = await createAdminClient().rpc("save_card_review", {
    p_student: v.id, p_card: id, p_expected: p.state.last_at, p_stability: step.stability, p_difficulty: step.difficulty, p_lapse: rating === 1,
    p_due: dueAt(step), p_now: new Date(nowMs()).toISOString(), p_day: pktDate(), p_new_limit: limit,
  });
  if (error) return { ok: false, error: "Not saved. Check your connection and rate it again." };
  if (data === "limit") return { ok: false, error: "You have started all the new cards for today. The rest wait until tomorrow." };
  if (data === "gone") return { ok: false, error: "This card is not available any more." };
  const [next, now] = await Promise.all([pick(v.id, cat, limit, scope, skip), count(v.id, cat, scope)]);
  return { ok: true, next, tally: now };
}

/** Review all: one card of a topic by its number. It only reads. Nothing about the student is loaded, so no date, limit or count can change. Paid only. */
export async function reviewCard(topicId: string, n: number): Promise<{ card: CardFace | null; total: number; error?: string }> {
  const v = await requireViewer();
  if (v.plan === "free") return { card: null, total: 0, error: "Flashcards are part of the paid plans." };
  const cat = await getCatalog();
  if (!UUID.test(topicId) || !placeOf(cat, topicId) || !Number.isInteger(n) || n < 0) return { card: null, total: 0 };
  const { row, total } = await cardAt(topicId, n);
  return { card: row && (await face(cat, row)), total };
}

export async function markCard(id: string, on: boolean): Promise<{ ok: boolean }> {
  const v = await requireViewer();
  if (v.plan === "free" || !UUID.test(id)) return { ok: false };
  const p = await loadCard(v.id, id);
  if (!p || !placeOf(await getCatalog(), p.row.topic_id)) return { ok: false };
  const { error } = await createAdminClient().from("flashcard_reviews").upsert({ student_id: v.id, card_id: id, marked: on }, { onConflict: "student_id,card_id" });
  return { ok: !error };
}

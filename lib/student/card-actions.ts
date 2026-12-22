"use server";

import { requireViewer } from "@/lib/auth/session";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalog, placeOf, type Catalog } from "@/lib/student/catalog";
import { dueAt, loadCard, newPerDay, pickCard, topicsOf, type CardKind, type CardSet, type Picked } from "@/lib/student/cards";
import { AGAIN_MINUTES, type Rating } from "@/lib/student/fsrs";
import type { ScopeParams } from "@/lib/student/scope";
import { nowMs, pktDate } from "@/lib/time";

export type StudyScope = ScopeParams & { set?: CardSet };
export type StudyCard = { id: string; kind: CardKind; front: string; back: string; image: string | null; place: string; source: { label: string; href: string } | null; marked: boolean; isNew: boolean; last: string | null; times: Record<Rating, string> };
type Next = { card: StudyCard | null; error?: string };

const UUID = /^[0-9a-f-]{36}$/;
const wait = (d: number) => (d === 0 ? `${AGAIN_MINUTES} min` : d === 1 ? "1 day" : d < 31 ? `${d} days` : d < 365 ? `${Math.round(d / 30.4)} ${Math.round(d / 30.4) === 1 ? "month" : "months"}` : `${(d / 365).toFixed(1).replace(/\.0$/, "")} years`);

async function show(cat: Catalog, p: Picked | null): Promise<StudyCard | null> {
  if (!p) return null;
  const at = placeOf(cat, p.row.topic_id), r = p.row;
  if (!at) return null; // not in this student's catalogue
  const note = cat.notes.find((n) => n.id === (r.note_id ?? r.chapter_id) && n.topic_id === r.topic_id && !n.locked);
  const source = r.mcq_id ? { label: "The MCQ behind this card", href: `/qbank/start?mcq=${r.mcq_id}&mode=tutor` }
    : note ? { label: note.title, href: r.chapter_id ? `/read/chapter/${note.id}?topic=${r.topic_id}` : `/read/note/${note.id}` } : null;
  return {
    id: r.id, kind: r.kind, front: r.front, back: r.back, image: r.image_r2_key && r2Configured() ? await r2SignedUrl(r.image_r2_key, 600) : null,
    place: `${at.topic.title}, ${at.subject.title}`, source, marked: p.state.marked, isNew: !p.state.last_at, last: p.state.last_at,
    times: { 1: wait(p.steps[1].days), 2: wait(p.steps[2].days), 3: wait(p.steps[3].days), 4: wait(p.steps[4].days) },
  };
}

const pick = async (student: string, cat: Catalog, limit: number | null, scope: StudyScope, skip: string[]) => show(cat, await pickCard(student, topicsOf(cat, scope), scope.set, limit ?? 0, skip.filter((x) => UUID.test(x)).slice(0, 50)));

/** One card at a time: the deck itself is never sent, so it cannot be exported. Paid only. */
export async function nextCard(scope: StudyScope, skip: string[] = []): Promise<Next> {
  const v = await requireViewer();
  if (v.plan === "free") return { card: null, error: "Flashcards are part of the paid plans." };
  const [cat, limit] = await Promise.all([getCatalog(), newPerDay()]);
  return { card: await pick(v.id, cat, limit, scope, skip) };
}

/** Saves one rating and returns the next card. The database refuses a second copy of the same rating and new cards over the daily limit. */
export async function rateCard(id: string, rating: number, last: string | null, scope: StudyScope, skip: string[] = []): Promise<{ ok: boolean; error?: string; next?: StudyCard | null }> {
  const v = await requireViewer();
  if (v.plan === "free") return { ok: false, error: "Flashcards are part of the paid plans." };
  if (!UUID.test(id) || ![1, 2, 3, 4].includes(rating)) return { ok: false, error: "That rating was not saved." };
  const [p, cat, limit] = await Promise.all([loadCard(v.id, id), getCatalog(), newPerDay()]);
  if (!p || !placeOf(cat, p.row.topic_id)) return { ok: false, error: "This card is not available any more." };
  if (p.state.last_at !== last) return { ok: true, next: await pick(v.id, cat, limit, scope, skip) }; // the first of two clicks already counted
  const step = p.steps[rating as Rating];
  const { data, error } = await createAdminClient().rpc("save_card_review", {
    p_student: v.id, p_card: id, p_expected: p.state.last_at, p_stability: step.stability, p_difficulty: step.difficulty, p_lapse: rating === 1,
    p_due: dueAt(step), p_now: new Date(nowMs()).toISOString(), p_day: pktDate(), p_new_limit: limit ?? 0,
  });
  if (error) return { ok: false, error: "Not saved. Check your connection and rate it again." };
  if (data === "limit") return { ok: false, error: "You have started all the new cards for today. The rest wait until tomorrow." };
  if (data === "gone") return { ok: false, error: "This card is not available any more." };
  return { ok: true, next: await pick(v.id, cat, limit, scope, skip) };
}

export async function markCard(id: string, on: boolean): Promise<{ ok: boolean }> {
  const v = await requireViewer();
  if (v.plan === "free" || !UUID.test(id)) return { ok: false };
  const p = await loadCard(v.id, id);
  if (!p || !placeOf(await getCatalog(), p.row.topic_id)) return { ok: false };
  const { error } = await createAdminClient().from("flashcard_reviews").upsert({ student_id: v.id, card_id: id, marked: on }, { onConflict: "student_id,card_id" });
  return { ok: !error };
}

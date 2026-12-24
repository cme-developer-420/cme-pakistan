"use server";

import { redirect, RedirectType } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canRead, clampConf, clampSeconds, loadKeys, type AnswerState, type Key } from "@/lib/student/quiz";
import { recordAttempts } from "@/lib/student/attempts";

type Sess = { id: string; student_id: string; area: "qbank" | "quiz_builder"; mode: "tutor" | "practice"; question_ids: string[]; answers: Record<string, AnswerState>; finished_at: string | null };

async function mySession(id: string): Promise<{ s: Sess; viewerId: string } | null> {
  const v = await requireViewer();
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await (await createClient()).from("quiz_sessions").select("*").eq("id", id).maybeSingle(); // RLS: own rows only
  return data ? { s: data as Sess, viewerId: v.id } : null;
}
async function topicOf(mcqId: string) { const { data } = await createAdminClient().from("mcqs").select("topic_id").eq("id", mcqId).single(); return data?.topic_id as string; }

/** Tutor mode: grade ONE answer on the server. The key for this question is returned only now. */
export async function answerTutor(sessionId: string, mcqId: string, optionId: string, meta: { seconds?: number; confidence?: number }): Promise<{ error?: string; correct?: boolean; key?: Key; chosen?: string }> {
  const m = await mySession(sessionId);
  if (!m || m.s.mode !== "tutor" || m.s.finished_at) return { error: "This session is not available." };
  if (!m.s.question_ids.includes(mcqId)) return { error: "That question is not part of this session." };
  if (!(await canRead(mcqId))) return { error: "This question is locked on your plan." };
  const db = createAdminClient();
  const prev = m.s.answers[mcqId];
  const keys = await loadKeys([mcqId]);
  const key = keys[mcqId];
  if (!key || !Object.keys(key.explanations).includes(optionId)) return { error: "Unknown option." };
  if (prev?.o) return { correct: prev.o === key.correctId, key, chosen: prev.o }; // already answered: no changing, no double count
  const st: AnswerState = { ...prev, o: optionId, c: clampConf(meta.confidence) ?? undefined, s: clampSeconds(meta.seconds) };
  await db.from("quiz_sessions").update({ answers: { ...m.s.answers, [mcqId]: st } }).eq("id", sessionId);
  await recordAttempts([{ studentId: m.viewerId, mcqId, topicId: await topicOf(mcqId), chosenOptionId: optionId, isCorrect: optionId === key.correctId, seconds: st.s ?? 0, confidence: st.c ?? null, assisted: st.a === 1, mode: "tutor", area: m.s.area, sessionId }]);
  return { correct: optionId === key.correctId, key, chosen: optionId };
}

/** Practice mode: just remember the choice (no key revealed until the end). */
export async function savePracticeAnswer(sessionId: string, mcqId: string, optionId: string, meta: { seconds?: number; confidence?: number }) {
  const m = await mySession(sessionId);
  if (!m || m.s.mode !== "practice" || m.s.finished_at || !m.s.question_ids.includes(mcqId)) return { ok: false };
  const prev = m.s.answers[mcqId] ?? {};
  const st: AnswerState = { ...prev, o: optionId, c: clampConf(meta.confidence) ?? prev.c, s: (prev.s ?? 0) + clampSeconds(meta.seconds) };
  const { error } = await createAdminClient().from("quiz_sessions").update({ answers: { ...m.s.answers, [mcqId]: st } }).eq("id", sessionId);
  return { ok: !error };
}

/** Flag toggle, and "opened notes" (assisted) marker. Allowed in tutor/practice; never in mock. */
export async function setMark(sessionId: string, mcqId: string, what: "flag" | "assisted", on: boolean) {
  const m = await mySession(sessionId);
  if (!m || m.s.finished_at || !m.s.question_ids.includes(mcqId)) return { ok: false };
  const prev = m.s.answers[mcqId] ?? {};
  const st: AnswerState = what === "flag" ? { ...prev, f: on ? 1 : 0 } : prev.o && !prev.a ? prev : { ...prev, a: on ? 1 : 0 }; // after answering, notes no longer change the attempt
  await createAdminClient().from("quiz_sessions").update({ answers: { ...m.s.answers, [mcqId]: st } }).eq("id", sessionId);
  return { ok: true };
}

/** Finish: practice sessions are graded now (server-side); tutor attempts were already recorded. */
export async function finishSession(sessionId: string) {
  const m = await mySession(sessionId);
  if (!m) redirect("/qbank");
  if (!m.s.finished_at) {
    const db = createAdminClient();
    if (m.s.mode === "practice") {
      const keys = await loadKeys(m.s.question_ids);
      const { data: qs } = await db.from("mcqs").select("id,topic_id").in("id", m.s.question_ids);
      const topic = new Map((qs ?? []).map((q) => [q.id, q.topic_id]));
      const rows = m.s.question_ids.filter((id) => m.s.answers[id]?.o).map((id) => {
        const a = m.s.answers[id];
        return { studentId: m.viewerId, mcqId: id, topicId: topic.get(id)!, chosenOptionId: a.o!, isCorrect: a.o === keys[id]?.correctId, seconds: a.s ?? 0, confidence: a.c ?? null, assisted: a.a === 1, mode: "practice" as const, area: m.s.area, sessionId };
      });
      await recordAttempts(rows);
    }
    await db.from("quiz_sessions").update({ finished_at: new Date().toISOString() }).eq("id", sessionId).is("finished_at", null);
  }
  redirect(`/session/${sessionId}/result`, RedirectType.replace); // Back goes to where the session was started, not into the finished one
}

export async function reportMcq(mcqId: string, reason: string): Promise<{ ok: boolean; error?: string }> {
  const v = await requireViewer();
  const text = reason.trim().slice(0, 1000);
  if (!text) return { ok: false, error: "Please say what is wrong." };
  const sb = await createClient();
  const { data } = await sb.from("mcqs").select("id,public_id").eq("id", mcqId).maybeSingle();
  if (!data) return { ok: false, error: "Question not found." };
  await createAdminClient().from("content_reports").insert({ student_id: v.id, mcq_id: data.id, public_id: data.public_id, reason: text });
  return { ok: true };
}

export async function toggleBookmarkQuiet(mcqId: string): Promise<{ on: boolean; error?: string }> {
  const v = await requireViewer();
  const db = createAdminClient();
  const { data: has } = await db.from("bookmarks").select("id").eq("student_id", v.id).eq("target_type", "mcq").eq("target_id", mcqId).maybeSingle();
  if (has) { await db.from("bookmarks").delete().eq("id", has.id); return { on: false }; }
  if (!(await canRead(mcqId))) return { on: false, error: "This question is not open on your plan." };
  if (v.plan === "free") {
    const { data: lim } = await db.from("site_settings").select("value").eq("key", "free_bookmark_limit").single();
    const { count } = await db.from("bookmarks").select("id", { count: "exact", head: true }).eq("student_id", v.id);
    if ((count ?? 0) >= (parseInt(lim?.value ?? "20", 10) || 20)) return { on: false, error: "Your bookmarks are full on the Free plan. Remove one first." };
  }
  await db.from("bookmarks").insert({ student_id: v.id, target_type: "mcq", target_id: mcqId });
  revalidatePath("/bookmarks");
  return { on: true };
}

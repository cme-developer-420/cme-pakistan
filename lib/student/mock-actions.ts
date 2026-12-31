"use server";

import { redirect, RedirectType } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clampConf, clampSeconds, loadKeys, type AnswerState } from "@/lib/student/quiz";
import { recordAttempts } from "@/lib/student/attempts";
import { showsTo } from "@/lib/student/test-content";

const GRACE_MS = 5000; // network slack; the deadline itself is server time only

type MockSess = { id: string; student_id: string; mock_id: string; question_ids: string[]; deadline_at: string; started_at: string; answers: Record<string, AnswerState>; flagged: string[]; submitted_at: string | null };

/** Mock exams are paid. The deadline is fixed on the server at start; the device clock is irrelevant. */
export async function startMock(fd: FormData) {
  const v = await requireViewer();
  const mockId = String(fd.get("mock"));
  if (v.plan === "free") redirect("/plans");
  if (!/^[0-9a-f-]{36}$/.test(mockId)) redirect("/mocks");
  const db = createAdminClient();
  const { data: open } = await db.from("mock_sessions").select("id,deadline_at").eq("student_id", v.id).eq("mock_id", mockId).is("submitted_at", null).maybeSingle();
  if (open) redirect(`/mock/${open.id}`); // refresh / reconnect: resume the same exam
  const { data: mock } = await (await createClient()).from("mock_exams").select("id,title,time_limit_minutes").eq("id", mockId).eq("status", "published").maybeSingle();
  if (!mock || !showsTo(v.email, mock.id)) redirect("/mocks");
  const { data: qs } = await db.from("mock_exam_questions").select("mcq_id").eq("mock_id", mockId).order("position");
  const all = (qs ?? []).map((q) => q.mcq_id), readable = new Set((await (await createClient()).from("mcqs").select("id").in("id", all)).data?.map((q) => q.id));
  const ids = all.filter((id) => readable.has(id)); // a question of a hidden topic is not asked
  if (!ids.length) redirect("/mocks");
  const { data: sess } = await db.from("mock_sessions").insert({
    student_id: v.id, mock_id: mockId, question_ids: ids, total: ids.length, deadline_at: new Date(Date.now() + mock.time_limit_minutes * 60_000).toISOString(),
  }).select("id").single();
  if (sess) redirect(`/mock/${sess.id}`);
  // Another tab started the same exam a moment earlier (one open session per mock): join that one.
  const { data: other } = await db.from("mock_sessions").select("id").eq("student_id", v.id).eq("mock_id", mockId).is("submitted_at", null).maybeSingle();
  redirect(other ? `/mock/${other.id}` : "/mocks");
}

async function mine(id: string): Promise<MockSess | null> {
  const v = await requireViewer();
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await createAdminClient().from("mock_sessions").select("*").eq("id", id).eq("student_id", v.id).maybeSingle();
  return (data as MockSess) ?? null;
}

export async function saveMockAnswer(sessionId: string, mcqId: string, optionId: string | null, flag: boolean | null, meta?: { seconds?: number; confidence?: number }): Promise<{ ok: boolean; expired?: boolean }> {
  const s = await mine(sessionId);
  if (!s || s.submitted_at || !s.question_ids.includes(mcqId)) return { ok: false };
  if (Date.now() > new Date(s.deadline_at).getTime() + GRACE_MS) return { ok: false, expired: true };
  const prev = s.answers[mcqId] ?? {};
  const next: AnswerState = { ...prev, ...(optionId !== null ? { o: optionId, s: (prev.s ?? 0) + clampSeconds(meta?.seconds), c: clampConf(meta?.confidence) ?? prev.c } : {}) };
  const flagged = new Set(s.flagged);
  if (flag !== null) flag ? flagged.add(mcqId) : flagged.delete(mcqId);
  const { error } = await createAdminClient().from("mock_sessions").update({ answers: { ...s.answers, [mcqId]: next }, flagged: [...flagged] }).eq("id", sessionId);
  return { ok: !error };
}

/** Server grading of the student's own exam. Also called automatically when the page is opened after the deadline. */
export async function gradeMock(sessionId: string): Promise<void> {
  const db = createAdminClient(), s = await mine(sessionId);
  if (!s || s.submitted_at) return;
  const keys = await loadKeys(s.question_ids);
  const { data: qs } = await db.from("mcqs").select("id,topic_id").in("id", s.question_ids);
  const topic = new Map((qs ?? []).map((q) => [q.id, q.topic_id]));
  const answers = s.answers;
  let score = 0;
  const rows = s.question_ids.filter((id: string) => answers[id]?.o).map((id: string) => {
    const a = answers[id]; const correct = a.o === keys[id]?.correctId; if (correct) score++;
    return { studentId: s.student_id, mcqId: id, topicId: topic.get(id)!, chosenOptionId: a.o!, isCorrect: correct, seconds: a.s ?? 0, confidence: a.c ?? null, assisted: false, mode: "mock" as const, area: "mock" as const, sessionId };
  });
  // claim the submission first so a double submit cannot grade twice
  const { data: claimed } = await db.from("mock_sessions").update({ submitted_at: new Date().toISOString(), score, total: s.question_ids.length }).eq("id", sessionId).is("submitted_at", null).select("id");
  if (claimed?.length) await recordAttempts(rows);
}

export async function submitMock(sessionId: string) {
  await gradeMock(sessionId);
  redirect(`/mock/${sessionId}/result`, RedirectType.replace);
}

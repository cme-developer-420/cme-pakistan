"use server";

import { allowRate, requireViewer } from "@/lib/auth/session";
import { ask, explainMcq, getUsage, toReply, usageView, type AskInput, type AskReply, type Source, type UsageView } from "@/lib/ai/tutor";
import { HIGHLIGHT_MODES, MODES } from "@/lib/ai/prompt";
import { aiConfigured } from "@/lib/ai/provider";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f-]{36}$/;
const SLOW_DOWN = "You are asking very quickly. Please wait a minute and try again — this question was not counted.";

/** Validates everything from the browser; the plan always comes from the database (requireViewer). */
export async function askAction(raw: AskInput): Promise<AskReply> {
  const v = await requireViewer();
  const question = typeof raw?.question === "string" ? raw.question.trim() : "";
  const mode = MODES.includes(raw?.mode) ? raw.mode : "normal";
  const topicId = typeof raw?.topicId === "string" && UUID.test(raw.topicId) ? raw.topicId : null;
  const conversationId = typeof raw?.conversationId === "string" && UUID.test(raw.conversationId) ? raw.conversationId : null;
  const h = raw?.highlight;
  const highlight = h && typeof h.from === "string" && typeof h.text === "string" && HIGHLIGHT_MODES.includes(h.mode) ? { from: h.from.slice(0, 120), text: h.text.slice(0, 1500), mode: h.mode } : null;
  if (!highlight && (question.length < 2 || question.length > 1000)) return { ok: false, code: "invalid", error: "Please type a question (up to 1,000 characters)." };
  if (highlight && question.length > 1000) return { ok: false, code: "invalid", error: "Please keep the question under 1,000 characters." };
  if (!(await allowRate("ai", v.id))) return { ok: false, code: "invalid", error: SLOW_DOWN };
  return toReply(await ask(v, { question, mode, topicId, highlight, conversationId }));
}

export async function explainAction(sessionId: string, mcqId: string): Promise<AskReply> {
  const v = await requireViewer();
  if (!UUID.test(String(sessionId)) || !UUID.test(String(mcqId))) return { ok: false, code: "invalid", error: "Invalid request." };
  if (!(await allowRate("ai", v.id))) return { ok: false, code: "invalid", error: SLOW_DOWN };
  return toReply(await explainMcq(v, sessionId, mcqId));
}

export async function usageAction(): Promise<{ usage: UsageView; configured: boolean }> {
  const v = await requireViewer();
  return { usage: usageView(await getUsage(v)), configured: aiConfigured() };
}

export type PastChat = { id: string; at: string; title: string };
export type PastTurn = { q: string; a: string | null; refused: boolean; sources: Source[] };

/** The student's own past conversations, newest first (paid plans only — Free has no AI). */
export async function historyAction(): Promise<PastChat[]> {
  const v = await requireViewer();
  if (v.plan === "free") return [];
  const { data } = await createAdminClient().from("ai_conversations").select("id, created_at, ai_messages(question, created_at)")
    .eq("student_id", v.id).order("created_at", { ascending: false }).limit(30);
  return (data ?? []).flatMap((c) => {
    const first = ((c.ai_messages ?? []) as { question: string; created_at: string }[]).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    return first ? [{ id: c.id, at: c.created_at, title: first.question.trim() || "Highlighted passage" }] : [];
  });
}

export async function conversationAction(id: string): Promise<PastTurn[]> {
  const v = await requireViewer();
  if (v.plan === "free" || !UUID.test(String(id))) return [];
  const db = createAdminClient();
  const { data: own } = await db.from("ai_conversations").select("id").eq("id", id).eq("student_id", v.id).maybeSingle();
  if (!own) return [];
  const { data } = await db.from("ai_messages").select("question, answer, refused, sources").eq("conversation_id", id).order("created_at").limit(100);
  return (data ?? []).map((m) => ({ q: m.question.trim() || "Highlighted passage", a: m.answer, refused: m.refused, sources: (m.sources ?? []) as Source[] }));
}

"use server";

import { allowRate, requireViewer } from "@/lib/auth/session";
import { ask, explainMcq, getUsage, type AskInput, type AskResult, type Usage } from "@/lib/ai/tutor";
import { HIGHLIGHT_MODES, MODES } from "@/lib/ai/prompt";
import { aiConfigured } from "@/lib/ai/provider";

const UUID = /^[0-9a-f-]{36}$/;
const SLOW_DOWN = "You are asking very quickly. Please wait a minute and try again — this question was not counted.";

/** Validates everything from the browser; the plan always comes from the database (requireViewer). */
export async function askAction(raw: AskInput): Promise<AskResult> {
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
  return ask(v, { question, mode, topicId, highlight, conversationId });
}

export async function explainAction(sessionId: string, mcqId: string): Promise<AskResult> {
  const v = await requireViewer();
  if (!UUID.test(String(sessionId)) || !UUID.test(String(mcqId))) return { ok: false, code: "invalid", error: "Invalid request." };
  if (!(await allowRate("ai", v.id))) return { ok: false, code: "invalid", error: SLOW_DOWN };
  return explainMcq(v, sessionId, mcqId);
}

export async function usageAction(): Promise<{ usage: Usage; configured: boolean }> {
  const v = await requireViewer();
  return { usage: await getUsage(v), configured: aiConfigured() };
}

import { createAdminClient } from "@/lib/supabase/admin";
import { AiError, aiConfigured, aiModelName, chat, embed, embeddingsConfigured } from "@/lib/ai/provider";
import { MAX_TOKENS, buildMessages, isRefusal, refusalFor, cacheKey, keywordTerms, normalizeQuestion, parseAnswer, squash, type HighlightMode, type Mode } from "@/lib/ai/prompt";
import { pagesOf } from "@/lib/ai/chunks";
import { PLAN_CONFIG } from "@/lib/plans";
import { pktDate, pktMonthStart } from "@/lib/time";
import type { Viewer } from "@/lib/auth/session";
import { isTestTitle, seesTest } from "@/lib/student/test-content";

export type Source = { label: string; href: string | null };
export type Usage = { plan: Viewer["plan"]; dayUsed: number; dayLimit: number; monthUsed: number; monthLimit: number; overDaily: boolean };
export type AskResult =
  | { ok: true; answer: string; refused: boolean; sources: Source[]; usage: Usage; conversationId: string | null }
  | { ok: false; code: "locked" | "limit" | "unavailable" | "invalid" | "busy"; error: string; usage?: Usage };

/** What the browser gets: plain words, never the limit numbers (those stay on the server). */
export type Level = "plenty" | "low" | "done";
export type UsageView = { plan: Viewer["plan"]; today: Level; month: Level };
export type AskReply =
  | (Omit<Extract<AskResult, { ok: true }>, "usage"> & { usage: UsageView })
  | (Omit<Extract<AskResult, { ok: false }>, "usage"> & { usage?: UsageView });
const level = (used: number, limit: number, lowShare: number): Level => (used >= limit ? "done" : (limit - used) / limit <= lowShare ? "low" : "plenty");
export function usageView(u: Usage): UsageView {
  return { plan: u.plan, today: u.dayLimit ? level(u.dayUsed, u.dayLimit, 0.3) : "done", month: u.monthLimit ? level(u.monthUsed, u.monthLimit, 0.15) : "done" };
}
export const toReply = (r: AskResult): AskReply => (r.usage ? { ...r, usage: usageView(r.usage) } : { ...r, usage: undefined }) as AskReply;

type Feature = "chat" | "highlight" | "explain";
type Ctx = { n: number; text: string; source: Source; key: string; id: string };

const KIND_LABEL: Record<string, string> = { lecture: "Lecture notes", revision: "Revision notes", textbook: "Textbook notes" };
const monthName = (ymd: string) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const nextMonthStart = () => { const [y, m] = pktDate().split("-").map(Number); return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`; };

export async function getUsage(v: Viewer): Promise<Usage> {
  const cfg = PLAN_CONFIG[v.plan];
  const { data } = await createAdminClient().from("ai_usage").select("day, count").eq("student_id", v.id).gte("day", pktMonthStart());
  const today = pktDate();
  const monthUsed = (data ?? []).reduce((a, r) => a + r.count, 0), dayUsed = (data ?? []).filter((r) => r.day === today).reduce((a, r) => a + r.count, 0);
  return { plan: v.plan, dayUsed, dayLimit: cfg.aiDaily, monthUsed, monthLimit: cfg.aiMonthly, overDaily: cfg.aiDaily > 0 && dayUsed >= cfg.aiDaily };
}

/** Plan check FIRST (before any retrieval or cache), then the hard monthly cap (atomic). */
async function gate(v: Viewer, feature: Feature): Promise<{ ok: true } | Extract<AskResult, { ok: false }>> {
  if (v.plan === "free") return { ok: false, code: "locked", error: "The AI tutor is part of the Monthly and Yearly plans." };
  if (!aiConfigured()) return { ok: false, code: "unavailable", error: "The AI tutor is not available yet. Everything else on CME works as normal." };
  const { data, error } = await createAdminClient().rpc("ai_take", { p_student: v.id, p_feature: feature, p_monthly: PLAN_CONFIG[v.plan].aiMonthly });
  const row = (data as { allowed: boolean }[] | null)?.[0];
  if (error || !row) return { ok: false, code: "busy", error: "Could not check your AI limit. Please try again." };
  if (!row.allowed) return { ok: false, code: "limit", error: `That's it for this month's AI Tutor — it will reset on ${monthName(nextMonthStart())} (Pakistan time).${v.plan === "monthly" ? " Yearly gives you more." : ""}`, usage: await getUsage(v) };
  return { ok: true };
}
const refund = (v: Viewer, feature: Feature) => createAdminClient().rpc("ai_refund", { p_student: v.id, p_feature: feature });

async function retrieve(v: Viewer, question: string, topicId: string | null, limit: number): Promise<Ctx[]> {
  const db = createAdminClient();
  const terms = keywordTerms(question);
  // normalised text: a repeat that differs only in case/spacing gets the same passages, so the exact-match cache still hits
  const vec = embeddingsConfigured() ? await embed([normalizeQuestion(question)]).then((r) => r?.[0] ?? null).catch(() => null) : null;
  const run = (topic: string | null) => db.rpc("ai_retrieve", { p_terms: terms, p_embedding: vec ? `[${vec.join(",")}]` : null, p_topic: topic, p_limit: limit });
  let { data } = await run(topicId);
  if (topicId && !(data ?? []).length) ({ data } = await run(null));
  type R = { source_type: string; source_id: string; topic_id: string; page_from: number; page_to: number; chunk_text: string; content_version: number; source_kind: string; source_title: string; topic_title: string };
  return ((data ?? []) as R[]).filter((r) => seesTest(v.email) || !(isTestTitle(r.source_title) || isTestTitle(r.topic_title))).map((r, i) => ({
    n: i + 1, text: r.chunk_text, id: r.source_id,
    key: `${r.source_type}:${r.source_id}:${r.topic_id}:${r.content_version}:${r.page_from}`,
    source: {
      label: `${KIND_LABEL[r.source_kind] ?? "Notes"} › ${r.topic_title} › ${r.source_title} · page ${r.page_from}`,
      href: r.source_type === "note" ? `/read/note/${r.source_id}` : `/read/chapter/${r.source_id}?topic=${r.topic_id}`,
    },
  }));
}

/** A highlight must really come from a published CME source the student is reading (not free text). */
async function verifyHighlight(v: Viewer, from: string, text: string): Promise<Ctx | null> {
  const db = createAdminClient();
  const [kind, id, topic] = from.split(":");
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 3 || t.length > 1500 || !/^[0-9a-f-]{36}$/.test(id ?? "")) return null;
  if (kind === "note") {
    const { data: n } = await db.from("notes").select("id, kind, title, status, extracted_text, content_version, topic_id, topics(title)").eq("id", id).maybeSingle();
    if (n?.status !== "published" || (isTestTitle(n.title) && !seesTest(v.email)) || !squash(n.extracted_text ?? "").includes(squash(t))) return null;
    await db.from("highlights").insert({ student_id: v.id, note_id: id, selected_text: t });
    const topicTitle = (n.topics as unknown as { title: string } | null)?.title ?? "Topic";
    return { n: 1, text: t, id, key: `note:${id}:${n.content_version}`, source: { label: `${KIND_LABEL[n.kind]} › ${topicTitle} › ${n.title}`, href: `/read/note/${id}` } };
  }
  if (kind === "chapter" && /^[0-9a-f-]{36}$/.test(topic ?? "")) {
    const [{ data: c }, { data: tick }] = await Promise.all([
      db.from("textbook_chapters").select("id, title, status, extracted_text, content_version").eq("id", id).maybeSingle(),
      db.from("chapter_topics").select("page_from, page_to, topics(title)").eq("chapter_id", id).eq("topic_id", topic).maybeSingle(),
    ]);
    if (c?.status !== "published" || !tick || (isTestTitle(c.title) && !seesTest(v.email))) return null;
    const range = pagesOf(c.extracted_text).slice(tick.page_from - 1, tick.page_to).join(" ");
    if (!squash(range).includes(squash(t))) return null;
    await db.from("highlights").insert({ student_id: v.id, chapter_id: id, selected_text: t });
    const topicTitle = (tick.topics as unknown as { title: string } | null)?.title ?? "Topic";
    return { n: 1, text: t, id, key: `chapter:${id}:${topic}:${c.content_version}`, source: { label: `Textbook notes › ${topicTitle} › ${c.title}`, href: `/read/chapter/${id}?topic=${topic}` } };
  }
  return null;
}

async function remember(v: Viewer, conversationId: string | null, question: string, answer: string, sources: Source[], refused: boolean, fromCache: boolean) {
  const db = createAdminClient();
  let conv = conversationId;
  if (conv) { const { data } = await db.from("ai_conversations").select("id").eq("id", conv).eq("student_id", v.id).maybeSingle(); if (!data) conv = null; }
  if (!conv) { const { data } = await db.from("ai_conversations").insert({ student_id: v.id }).select("id").single(); conv = data?.id ?? null; }
  if (conv) await db.from("ai_messages").insert({ conversation_id: conv, question: question.slice(0, 2000), answer, sources, refused, from_cache: fromCache, model_name: aiModelName() });
  return conv;
}

/** Answer from context: exact-match cache first (no queue), else the provider. Usage was already taken. */
async function answerFrom(v: Viewer, feature: Feature, ctx: Ctx[], o: { question: string; mode: Mode; context: string; highlight?: { text: string; mode: HighlightMode } | null; mcq?: string | null; extraSources?: Source[] }) {
  const db = createAdminClient();
  const key = cacheKey({ feature, question: o.question, mode: o.mode + (o.highlight ? ":" + o.highlight.mode : ""), context: o.context, sources: ctx.map((c) => c.key), model: aiModelName(), scope: "paid" });
  const { data: hit } = await db.from("ai_cache").select("answer, sources").eq("key_hash", key).maybeSingle();
  if (hit) return { answer: hit.answer as string, sources: hit.sources as Source[], refused: isRefusal(hit.answer as string), fromCache: true };
  const raw = await chat(buildMessages({ question: o.question, mode: o.mode, passages: ctx.map((c) => ({ n: c.n, text: c.text })), highlight: o.highlight, mcq: o.mcq }),
    { maxTokens: MAX_TOKENS[o.mode], priority: v.plan === "yearly" ? "yearly" : "monthly" });
  const p = parseAnswer(raw, ctx.length);
  const picked = p.refused ? [] : (p.used?.length ? ctx.filter((c) => p.used!.includes(c.n)) : ctx);
  const seen = new Set<string>();
  const sources = p.refused ? [] : [...(o.extraSources ?? []), ...picked.map((c) => c.source)].filter((s) => (seen.has(s.label) ? false : (seen.add(s.label), true)));
  await db.from("ai_cache").upsert({ key_hash: key, answer: p.answer, sources, source_ids: [...new Set(ctx.map((c) => c.id))] }, { onConflict: "key_hash", ignoreDuplicates: true });
  return { answer: p.answer, sources, refused: p.refused, fromCache: false };
}

async function finish(v: Viewer, feature: Feature, conversationId: string | null, question: string, run: () => Promise<{ answer: string; sources: Source[]; refused: boolean; fromCache: boolean } | null>): Promise<AskResult> {
  try {
    const r = await run();
    if (!r) { await refund(v, feature); return { ok: false, code: "invalid", error: "That text could not be matched to your CME notes. Please select it again from the notes." }; }
    const conv = await remember(v, conversationId, question, r.answer, r.sources, r.refused, r.fromCache);
    return { ok: true, answer: r.answer, refused: r.refused, sources: r.sources, usage: await getUsage(v), conversationId: conv };
  } catch (e) {
    await refund(v, feature);
    await noteProviderProblem(e);
    return { ok: false, code: e instanceof AiError && e.code === "not_configured" ? "unavailable" : "busy", error: e instanceof AiError ? e.message : "The AI could not answer. Please try again." };
  }
}

/** Provider refusals/timeouts show on Admin Home (connection status) — at most one log row per 10 minutes. */
async function noteProviderProblem(e: unknown) {
  if (!(e instanceof AiError) || e.code === "not_configured") return;
  const db = createAdminClient();
  const { count } = await db.from("ops_log").select("id", { count: "exact", head: true }).eq("kind", "ai_provider").gte("created_at", new Date(Date.now() - 600_000).toISOString());
  if (!count) await db.from("ops_log").insert({ kind: "ai_provider", ok: false, detail: { message: e.message, status: (e.cause as { status?: number } | undefined)?.status ?? null } });
}

export type AskInput = { question: string; mode: Mode; topicId?: string | null; highlight?: { from: string; text: string; mode: HighlightMode } | null; conversationId?: string | null };

export async function ask(v: Viewer, input: AskInput): Promise<AskResult> {
  const feature: Feature = input.highlight ? "highlight" : "chat";
  const g = await gate(v, feature);
  if (!g.ok) return g;
  const question = input.question.trim();
  return finish(v, feature, input.conversationId ?? null, question, async () => {
    if (input.highlight) {
      const h = await verifyHighlight(v, input.highlight.from, input.highlight.text);
      if (!h) return null;
      return answerFrom(v, feature, [h], { question: question || "Explain this passage.", mode: input.mode, context: input.highlight.from, highlight: { text: h.text, mode: input.highlight.mode } });
    }
    const ctx = await retrieve(v, question, input.topicId ?? null, 6);
    if (!ctx.length) return { answer: refusalFor(question), sources: [], refused: true, fromCache: false };
    return answerFrom(v, feature, ctx, { question, mode: input.mode, context: input.topicId ?? "all" });
  });
}

/** Explain-after-wrong: only for an MCQ this student has already answered in this session. */
export async function explainMcq(v: Viewer, sessionId: string, mcqId: string): Promise<AskResult> {
  const db = createAdminClient();
  const { data: att } = await db.from("attempts").select("chosen_option_id").eq("student_id", v.id).eq("session_id", sessionId).eq("mcq_id", mcqId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!att) return { ok: false, code: "invalid", error: "Answer the question first." };
  const g = await gate(v, "explain");
  if (!g.ok) return g;
  const { data: m } = await db.from("mcqs").select("id, public_id, stem, topic_id, content_version, status, mcq_options(id, label, text, is_correct, explanation, position)").eq("id", mcqId).maybeSingle();
  const opts = ((m?.mcq_options ?? []) as { id: string; label: string; text: string; is_correct: boolean; explanation: string; position: number }[]).sort((a, b) => a.position - b.position);
  const correct = opts.find((o) => o.is_correct), chose = opts.find((o) => o.id === att.chosen_option_id);
  const question = `Why is ${correct?.label ?? "the marked option"} correct${chose && chose.id !== correct?.id ? ` and why is my answer ${chose.label} wrong` : ""}?`;
  return finish(v, "explain", null, `${m?.public_id ?? "MCQ"}: ${question}`, async () => {
    if (!m || m.status !== "published" || !correct) return null;
    const mcqText = [`${m.public_id}: ${m.stem}`, ...opts.map((o) => `${o.label}. ${o.text} — ${o.is_correct ? "correct" : "wrong"}. Team explanation: ${o.explanation}`), `Student chose: ${chose?.label ?? "—"}`].join("\n");
    const ctx = await retrieve(v, `${m.stem} ${correct.text}`, m.topic_id, 3);
    return answerFrom(v, "explain", ctx, {
      question, mode: "normal", context: `mcq:${m.id}:${m.content_version}:${att.chosen_option_id}`, mcq: mcqText,
      extraSources: [{ label: `MCQ ${m.public_id} explanations`, href: null }],
    });
  });
}

/**
 * The ONLY place that talks to an AI provider. Swapping provider = change exactly three settings:
 * AI_API_KEY, AI_BASE_URL (OpenAI-compatible base address), AI_MODEL. Nothing is hardcoded.
 * Embeddings are a separate, optional setting group (EMBEDDINGS_*); without it retrieval is keyword-only.
 */
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type Priority = "yearly" | "monthly";

const cfg = () => ({ key: process.env.AI_API_KEY ?? "", base: (process.env.AI_BASE_URL ?? "").replace(/\/+$/, ""), model: process.env.AI_MODEL ?? "" });
const ecfg = () => ({ key: process.env.EMBEDDINGS_API_KEY ?? "", base: (process.env.EMBEDDINGS_BASE_URL ?? "").replace(/\/+$/, ""), model: process.env.EMBEDDINGS_MODEL ?? "" });

export const aiConfigured = () => { const c = cfg(); return !!(c.key && c.base && c.model); };
export const embeddingsConfigured = () => { const c = ecfg(); return !!(c.key && c.base && c.model); };
export const aiModelName = () => cfg().model;

export class AiError extends Error {
  code: "not_configured" | "busy" | "failed";
  constructor(code: "not_configured" | "busy" | "failed", message: string, cause?: unknown) { super(message, { cause }); this.code = code; }
}

// Per-server-instance queue: when the provider is slow/limited, requests wait instead of being refused.
// Yearly students are served before Monthly; cache hits never enter this queue.
const MAX_CONCURRENT = 4, MAX_WAIT_MS = 60_000;
let active = 0;
const waiting: { pri: number; seq: number; go: () => void }[] = [];
let seq = 0;
function acquire(p: Priority): Promise<void> {
  if (active < MAX_CONCURRENT) { active++; return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const item = { pri: p === "yearly" ? 0 : 1, seq: seq++, go: () => { clearTimeout(timer); active++; resolve(); } };
    const timer = setTimeout(() => { const i = waiting.indexOf(item); if (i >= 0) waiting.splice(i, 1); reject(new AiError("busy", "The AI is busy right now. Please try again in a minute.")); }, MAX_WAIT_MS);
    waiting.push(item); waiting.sort((a, b) => a.pri - b.pri || a.seq - b.seq);
  });
}
function release() { active--; const next = waiting.shift(); if (next) next.go(); }

const BUSY = "The AI tutor has reached its capacity for now. Please try again later — this question was not counted.";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(url: string, key: string, body: unknown, timeoutMs: number) {
  return fetch(url, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs), cache: "no-store",
  });
}

/**
 * One chat completion. Bounded timeout and retries (429/5xx); Yearly gets one extra retry.
 * Cost control: reasoning effort "low" (answers are short and come from given passages) and a token ceiling.
 * No temperature: reasoning models reject sampling fields. A provider/model that does not accept
 * reasoning_effort gets the same request once without it, so swapping the three settings needs no code change.
 */
export async function chat(messages: ChatMessage[], opts: { maxTokens: number; priority: Priority }): Promise<string> {
  const c = cfg();
  if (!c.key || !c.base || !c.model) throw new AiError("not_configured", "AI is not configured: set AI_API_KEY, AI_BASE_URL and AI_MODEL.");
  await acquire(opts.priority);
  try {
    const tries = opts.priority === "yearly" ? 3 : 2;
    let effort = true;
    for (let attempt = 0; attempt <= tries; attempt++) {
      let res: Response;
      try {
        const body = { model: c.model, messages, max_completion_tokens: opts.maxTokens, ...(effort ? { reasoning_effort: "low" } : {}) };
        res = await post(`${c.base}/chat/completions`, c.key, body, 90_000);
        if (res.status === 400 && effort && /reasoning_effort/i.test(await res.clone().text())) { effort = false; attempt--; continue; }
      } catch (e) {
        // A timeout is not retried: the provider may still be spending capacity on it. Network errors are.
        if (attempt < tries && (e as Error).name !== "TimeoutError") { await sleep(800 * 2 ** attempt); continue; }
        throw new AiError("busy", "The AI did not answer in time. Please try again.", e);
      }
      if (res.ok) {
        const j = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: string } }[] };
        // Never show a cut-off answer (medical content): treated as a failure, the student's count is refunded.
        if (j.choices?.[0]?.finish_reason === "length") throw new AiError("failed", "The answer was too long to finish. Please try again or ask for a short answer.");
        // Reasoning models may return their thinking inline; students only ever see the answer.
        const text = j.choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
        if (!text) throw new AiError("failed", "The AI returned an empty answer. Please try again.");
        return text;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < tries) { await sleep(800 * 2 ** attempt); continue; }
      // 429 after retries = provider rate/quota limit — say so honestly.
      throw new AiError(res.status === 429 ? "busy" : "failed", res.status === 429 ? BUSY : "The AI could not answer. Please try again.", { status: res.status });
    }
    throw new AiError("busy", BUSY);
  } finally { release(); }
}

/** Embeddings for retrieval/indexing; null when EMBEDDINGS_* is not set (keyword-only retrieval). */
export async function embed(texts: string[]): Promise<number[][] | null> {
  const c = ecfg();
  if (!c.key || !c.base || !c.model || !texts.length) return null;
  const res = await post(`${c.base}/embeddings`, c.key, { model: c.model, input: texts }, 30_000);
  if (!res.ok) throw new AiError("failed", `Embeddings request failed (${res.status}).`);
  const j = (await res.json()) as { data?: { embedding: number[]; index?: number }[] };
  const rows = (j.data ?? []).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((d) => d.embedding);
  if (rows.length !== texts.length) throw new AiError("failed", "Embeddings response did not match the request.");
  return rows;
}

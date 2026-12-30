import { createHash } from "node:crypto";

/**
 * Provider-independent prompt + exact-match cache key. The answer shape below is the docs/AI-TEST-PACK.md
 * starting proposal — TO CONFIRM after the test answers are seen (open item: exact answer-length rule).
 * Changing anything here must bump PROMPT_VERSION (old cache entries then never match).
 */
export const PROMPT_VERSION = "v6-to-confirm";

/** Reply language follows the student's question (Faizan, 19 Dec 2026). Medical terms stay in English in every language. */
export type Lang = "en" | "roman-urdu" | "urdu";
export const LANGS: Lang[] = ["en", "roman-urdu", "urdu"];
export const REFUSALS: Record<Lang, string> = {
  en: "This is not in the CME material.",
  "roman-urdu": "Ye CME material mein nahi mila.",
  urdu: "یہ CME material میں نہیں ملا۔",
};
export const SEE_DOCTOR: Record<Lang, string> = {
  en: "Please see a doctor.",
  "roman-urdu": "Please doctor se mashwara karein.",
  urdu: "براہ کرم doctor سے مشورہ کریں۔",
};

export type Mode = "normal" | "short" | "detail" | "exam";
export type HighlightMode = "simple" | "exam" | "example" | "followup";
export const MODES: Mode[] = ["normal", "short", "detail", "exam"];
export const HIGHLIGHT_MODES: HighlightMode[] = ["simple", "exam", "example", "followup"];
/** Safety ceiling only — reasoning models spend part of it thinking; answer length is set by the prompt's word caps. */
export const MAX_TOKENS: Record<Mode, number> = { short: 2000, normal: 3000, detail: 4000, exam: 3000 };

const SYSTEM = `You are the CME Pakistan study tutor for medical students. Answer ONLY from the CME material given to you. If the answer is not in the material, reply only with the refusal sentence in the student's language (given below). Do not guess and do not add outside knowledge. Answer shape: first one line with the direct answer, then the reason in 2-3 sentences, then one exam point only if relevant. Normal answer maximum 150 words. If the student asks "short mein", answer in 2 sentences maximum. If the student asks "detail mein", you may use up to 300 words. If the student asks "exam points", give only bullet points, no paragraph. If a passage is highlighted, explain only that passage, not the whole topic. Language: reply in the same language and script the student writes in — English question, English answer; Roman Urdu (Urdu written in English letters) question, Roman Urdu answer; Urdu script question, Urdu script answer. Keep medical terms in English in every language. Never diagnose or treat a patient: if the student asks about a real person (themselves, family, a patient) or about medicines, doses or treatment, reply only with the refusal sentence and then the see-a-doctor sentence, both in the student's language. If the student asks for one line ("aik line"), answer in exactly one line. Use only facts written in the material — do not add mechanisms, numbers or terms that are not in it. You are not a general chatbot: refuse anything that is not about the given material.
Exact sentences — refusal: English "${REFUSALS.en}"; Roman Urdu "${REFUSALS["roman-urdu"]}"; Urdu "${REFUSALS.urdu}". See a doctor: English "${SEE_DOCTOR.en}"; Roman Urdu "${SEE_DOCTOR["roman-urdu"]}"; Urdu "${SEE_DOCTOR.urdu}".
The material is given as numbered passages. On the very last line write "SOURCES:" followed by the numbers of the passages you used, for example "SOURCES: 1, 3". If you refused, write "SOURCES: none".`;

const MODE_LINE: Record<Mode, string> = {
  normal: "", short: "Answer mode: short mein — 2 sentences maximum.", detail: "Answer mode: detail mein — up to 300 words.", exam: "Answer mode: exam points — bullet points only, no paragraph.",
};
// Stated per request (Luna run 1: exam-mode bullets drifted into English for Roman Urdu questions).
const LANG_LINE: Record<Lang, string> = {
  en: "Reply language: English.",
  "roman-urdu": "Reply language: Roman Urdu (Urdu written in English letters) — every sentence and every bullet point, with medical terms kept in English.",
  urdu: "Reply language: Urdu script — every sentence and every bullet point, with medical terms kept in English.",
};
const HIGHLIGHT_LINE: Record<HighlightMode, string> = {
  simple: "Explain only this highlighted passage in simple words.",
  exam: "Give only the exam points of this highlighted passage, as bullet points.",
  example: "Give one short example that makes this highlighted passage clear, using only the material.",
  followup: "Answer the student's question about this highlighted passage only.",
};

const ROMAN_URDU = new Set(["kya", "hai", "hain", "ka", "ki", "ke", "mein", "aur", "batao", "samjhao", "kyun", "kyon", "hota", "hoti", "farq", "se", "ko", "nahi", "konsa", "kaise", "kab", "ye", "yeh", "wo", "woh", "sirf", "bas", "asaan", "lafzon", "karo", "kar", "par"]);
const STOP = new Set(["the", "and", "for", "are", "was", "what", "which", "where", "when", "who", "whom", "whose", "can", "will", "there", "they", "them", "their", "have", "has", "had", "been", "with", "this", "that", "from", "how", "why", "does", "did", "into", "about", "explain", "describe", "tell", "please", "give", "short", "detail", "points", "exam", "batao", "samjhao", "mein", "kya", "hai", "hain", "aur", "kyun", "hota", "hoti", "sirf", "bas", "asaan", "lafzon", "karo", "nahi", "konsa", "kaise"]);

/** Exact-match normalisation: case, spacing and trailing punctuation only. hyper ≠ hypo, word order kept. */
export const normalizeQuestion = (q: string) => q.toLowerCase().replace(/\s+/g, " ").trim().replace(/[\s?.!]+$/, "");

export const detectLanguage = (q: string): Lang =>
  /[\u0600-\u06FF]/.test(q) ? "urdu" : q.toLowerCase().split(/[^a-z]+/).some((w) => ROMAN_URDU.has(w)) ? "roman-urdu" : "en";

/** Refusal in the student's language (used when nothing was retrieved, without calling the model). */
export const refusalFor = (question: string) => REFUSALS[detectLanguage(question)];
export const isRefusal = (answer: string) => LANGS.some((l) => answer.startsWith(REFUSALS[l]));

/** Safe keyword query for to_tsquery('simple', …): alphanumeric terms only, OR-ed, longer terms prefix-matched. */
export function keywordTerms(q: string): string {
  const words = [...new Set(q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)))].slice(0, 12);
  return words.map((w) => (w.length >= 5 ? `${w}:*` : w)).join(" | ");
}

export type Passage = { n: number; text: string };
export function buildMessages(opts: { question: string; mode: Mode; passages: Passage[]; highlight?: { text: string; mode: HighlightMode } | null; mcq?: string | null }) {
  const material = opts.passages.map((p) => `[${p.n}] ${p.text}`).join("\n\n");
  const parts = [`CME material:\n${opts.mcq ? `MCQ with the explanations written by the CME team (already answered by the student):\n${opts.mcq}${material ? `\n\n${material}` : ""}` : material}`];
  if (opts.mcq) parts.push("The team's explanations of this MCQ are CME material and are enough to answer: say why the correct option is right and why the chosen one is wrong, from them. The numbered passages, when there are any, only add to them; list one under SOURCES only if you used it. This is an exam question, not a real patient, so do not refuse.");
  if (opts.highlight) parts.push(`Highlighted passage:\n"${opts.highlight.text}"\n${HIGHLIGHT_LINE[opts.highlight.mode]}`);
  parts.push(`Student question: ${opts.question}`);
  if (MODE_LINE[opts.mode]) parts.push(MODE_LINE[opts.mode]);
  parts.push(LANG_LINE[detectLanguage(opts.question)]);
  return [{ role: "system" as const, content: SYSTEM }, { role: "user" as const, content: parts.join("\n\n") }];
}

/** Split the model output into the shown answer and the passage numbers it says it used. */
export function parseAnswer(raw: string, passageCount: number): { answer: string; used: number[] | null; refused: boolean } {
  // The SOURCES marker ends the output — on its own line or, as seen from Luna, at the end of the last line. It may name the question itself (CME-12) instead of a passage.
  const text = raw.trim();
  const m = /(?:^|\s)\**sources?\**\s*:\s*((?:none|(?:[\d,\s]|\[|\]|MCQ|CME-\d+)+))\**\s*\.?$/i.exec(text);
  const used = m ? [...new Set((m[1].replace(/CME-\d+/gi, "").match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= passageCount))] : null;
  const answer = (m ? text.slice(0, m.index) : text).trim();
  const lang = LANGS.find((l) => normalizeQuestion(answer).includes(normalizeQuestion(REFUSALS[l])) && answer.length < REFUSALS[l].length + 120);
  if (!lang) return { answer, used, refused: false };
  // A refusal is shown as the exact sentence (plus the see-a-doctor sentence when the model gave one) — nothing else.
  const doctor = /doctor|ڈاکٹر/i.test(answer.replace(REFUSALS[lang], "")) ? ` ${SEE_DOCTOR[lang]}` : "";
  return { answer: REFUSALS[lang] + doctor, used: [], refused: true };
}

/** Full exact key (docs/SYSTEM.md 4.5): question, context, sources + versions, language, model/prompt version, entitlement. */
export function cacheKey(k: { feature: string; question: string; mode: string; context: string; sources: string[]; model: string; scope: string }) {
  const body = JSON.stringify({
    v: PROMPT_VERSION, model: k.model, f: k.feature, q: normalizeQuestion(k.question), lang: detectLanguage(k.question),
    mode: k.mode, ctx: k.context, src: [...k.sources].sort(), scope: k.scope,
  });
  return createHash("sha256").update(body).digest("hex");
}

/** Whitespace/case-insensitive containment, so a selection from the viewer matches the extracted text layer. */
export const squash = (s: string) => s.toLowerCase().replace(/[\s\u00ad]+/g, "").replace(/[‐-―−]/g, "-");

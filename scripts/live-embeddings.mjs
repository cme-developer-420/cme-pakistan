// Live embeddings proof (OpenAI via EMBEDDINGS_* in .env.local; migration 0018 applied):
// 1) backfill existing passages and check every stored vector is 1536 long;
// 2) put the AI-TEST-PACK passages (team test material, labelled TEST) into the TEST lecture note,
//    re-index, and show that meaning search finds a passage for a question with NO shared keywords;
// 3) restore the TEST note exactly as it was. Never prints keys.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { env } from "./live-env.mjs";
import { svc, ok, done } from "./live-lib.mjs";

for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "EMBEDDINGS_API_KEY", "EMBEDDINGS_BASE_URL", "EMBEDDINGS_MODEL"]) process.env[k] = env[k] ?? "";
if (!process.env.EMBEDDINGS_API_KEY || !process.env.EMBEDDINGS_BASE_URL || !process.env.EMBEDDINGS_MODEL) { console.log("EMBEDDINGS_* not set in .env.local"); process.exit(1); }
const root = pathToFileURL(process.cwd() + "/").href;
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, n) { return s.startsWith("@/") ? { url: ${JSON.stringify(root)} + s.slice(2) + ".ts", shortCircuit: true } : n(s, c); }`));
let tokens = 0; const realFetch = globalThis.fetch;
globalThis.fetch = async (...a) => { const r = await realFetch(...a); if (String(a[0]).includes("/embeddings")) { try { tokens += Number((await r.clone().json()).usage?.total_tokens ?? 0); } catch { /* not JSON */ } } return r; };

const { embedMissing, indexSource } = await import(root + "lib/ai/chunks.ts");
const { embed } = await import(root + "lib/ai/provider.ts");
const { keywordTerms } = await import(root + "lib/ai/prompt.ts");
const dims = (e) => (typeof e === "string" ? JSON.parse(e).length : Array.isArray(e) ? e.length : 0);

// 1) backfill
const before = (await svc.from("content_chunks").select("id", { count: "exact", head: true }).is("embedding", null)).count;
const n = await embedMissing();
const { data: all } = await svc.from("content_chunks").select("id, embedding");
ok(`backfill: ${n} passages embedded (${before} were missing)`, n === before && all.every((c) => c.embedding !== null), `${all.filter((c) => !c.embedding).length} still missing`);
ok("every stored vector has 1536 numbers (text-embedding-3-small = 0018 column size)", all.every((c) => dims(c.embedding) === 1536), [...new Set(all.map((c) => dims(c.embedding)))].join(","));

// 2) meaning search on the AI-TEST-PACK passages
const A = "Heart failure is the inability of the heart to pump enough blood to meet the body's needs. In left ventricular failure, blood backs up into the lungs, causing breathlessness and orthopnoea. In right ventricular failure, blood backs up into the body, causing ankle oedema and raised JVP. BNP is released from stretched ventricles and rises in heart failure.";
const B = "Nephrotic syndrome is heavy proteinuria above 3.5 g/day with hypoalbuminaemia, oedema and hyperlipidaemia. Nephritic syndrome is haematuria with red cell casts, hypertension and oliguria, usually after glomerular inflammation. In nephrotic syndrome the urine is frothy; in nephritic syndrome it is cola-coloured.";
const { data: note } = await svc.from("notes").select("id, topic_id, extracted_text").like("title", "TEST Lecture notes — Topic One").single();
try {
  await svc.from("notes").update({ extracted_text: `TEST ${A}\n\nTEST ${B}` }).eq("id", note.id);
  await indexSource("note", note.id);
  const { data: rows } = await svc.from("content_chunks").select("page_from, chunk_text, embedding").eq("source_id", note.id).order("page_from");
  ok("re-indexed note: 2 passages, each embedded at publish time (1536)", rows.length === 2 && rows.every((r) => dims(r.embedding) === 1536));

  const q = "Why do the feet swell when the pumping organ is weak?";
  const terms = keywordTerms(q);
  const kwOnly = (await svc.rpc("ai_retrieve", { p_terms: terms, p_embedding: null, p_topic: null, p_limit: 6 })).data ?? [];
  ok("control: keyword search alone finds nothing for this question", kwOnly.length === 0, `terms "${terms}" → ${kwOnly.length} rows`);
  const [vec] = await embed([q]);
  for (const [label, topic] of [["all topics (HNSW nearest)", null], ["topic-scoped", note.topic_id]]) {
    const t0 = Date.now();
    const { data: hits, error } = await svc.rpc("ai_retrieve", { p_terms: terms, p_embedding: `[${vec.join(",")}]`, p_topic: topic, p_limit: 6 });
    const top = hits?.[0];
    ok(`meaning search (${label}) finds the heart-failure passage first`, !error && top?.source_id === note.id && top.chunk_text.includes("ankle oedema"), error?.message ?? `${top?.chunk_text.slice(0, 60)} · ${Date.now() - t0} ms`);
  }
  const { data: vOnly } = await svc.rpc("ai_retrieve", { p_terms: "", p_embedding: `[${vec.join(",")}]`, p_topic: null, p_limit: 6 });
  ok("pure vector ranking: heart-failure passage nearest, kidney passage after it", vOnly?.[0]?.chunk_text.includes("ankle oedema") && vOnly.findIndex((r) => r.chunk_text.includes("Nephrotic")) > 0, (vOnly ?? []).map((r) => r.chunk_text.slice(5, 30)).join(" | "));
  const wrong = await svc.rpc("ai_retrieve", { p_terms: "nephrotic", p_embedding: "[1,2,3]", p_topic: null, p_limit: 6 });
  ok("a query vector of another size is ignored; keyword search still answers", !wrong.error && wrong.data?.some((r) => r.chunk_text.includes("Nephrotic")), wrong.error?.message);
} finally {
  await svc.from("notes").update({ extracted_text: note.extracted_text }).eq("id", note.id);
  await indexSource("note", note.id);
  const { data: back } = await svc.from("content_chunks").select("chunk_text, embedding").eq("source_id", note.id);
  ok("TEST note restored and re-indexed with its embedding", back.length >= 1 && back.every((r) => r.chunk_text.includes("placeholder") && dims(r.embedding) === 1536));
}
console.log(`embedding tokens used: ${tokens} (text-embedding-3-small at $0.02 per 1M tokens ≈ $${(tokens * 0.02 / 1e6).toFixed(6)})`);
done();

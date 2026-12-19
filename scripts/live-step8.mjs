// Step 8 live proof: the real lib/ai/* server code against the real Supabase database, with a LOCAL
// mock OpenAI-compatible provider standing in for the undecided model (set only through the three
// settings, exactly like a real provider). TEST content only; everything it changes is restored.
// Needs migrations 0014 + 0015 applied and `node scripts/live-seed.mjs` data present.
// Usage: node scripts/live-step8.mjs
import { createServer } from "node:http";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { env } from "./live-env.mjs";
import { svc, ok, done } from "./live-lib.mjs";
import { SEED } from "./live-seed.mjs";

for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) process.env[k] = env[k];
for (const k of ["EMBEDDINGS_API_KEY", "EMBEDDINGS_BASE_URL", "EMBEDDINGS_MODEL"]) process.env[k] = "";
const root = pathToFileURL(process.cwd() + "/").href;
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) return { url: ${JSON.stringify(root)} + spec.slice(2) + ".ts", shortCircuit: true };
  return next(spec, ctx);
}`));

// ---- mock provider (records every request) ----
const calls = []; let retried = false;
const mock = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const j = JSON.parse(body || "{}"); const user = j.messages?.[1]?.content ?? "";
    calls.push({ path: req.url, auth: req.headers.authorization, model: j.model, user, max: j.max_tokens });
    if (user.includes("RETRYTEST") && !retried) { retried = true; res.writeHead(429).end("{}"); return; }
    const p1 = /\[1\] (.*)/.exec(user)?.[1] ?? "";
    const content = /weather/i.test(user) ? "Ye CME material mein nahi mila.\nSOURCES: none" : `MOCK answer from passage 1: ${p1.slice(0, 80)}\nSOURCES: 1`;
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});
await new Promise((r) => mock.listen(4011, "127.0.0.1", r));
const setProvider = (model) => { process.env.AI_API_KEY = "local-mock-key"; process.env.AI_BASE_URL = "http://127.0.0.1:4011/v1/"; process.env.AI_MODEL = model; };
setProvider("mock-model-A");

const { ask, explainMcq, getUsage } = await import(root + "lib/ai/tutor.ts");
const { indexSource } = await import(root + "lib/ai/chunks.ts");

// ---- TEST data ----
const users = {}; for (let page = 1; ; page++) { const { data } = await svc.auth.admin.listUsers({ page, perPage: 1000 }); for (const u of data.users) for (const [k, e] of Object.entries(SEED)) if (u.email === e) users[k] = u.id; if (data.users.length < 1000) break; }
const V = (k, plan) => ({ id: users[k], email: SEED[k], name: "TEST", role: "student", year: "1st Year", plan });
const free = V("free", "free"), monthly = V("monthly", "monthly"), yearly = V("yearly", "yearly");
const { data: notes } = await svc.from("notes").select("id, title, kind, extracted_text, topic_id").like("title", "TEST%");
const { data: chapter } = await svc.from("textbook_chapters").select("id, extracted_text").like("title", "TEST%").single();
const { data: ticks } = await svc.from("chapter_topics").select("topic_id, page_from, page_to").eq("chapter_id", chapter.id);
const lecOne = notes.find((n) => n.title.includes("Lecture notes — Topic One")), rev = notes.find((n) => n.kind === "revision");
const saved = { notes: notes.map((n) => ({ id: n.id, extracted_text: n.extracted_text })), chapter: chapter.extracted_text };
const T1 = ticks.find((t) => t.page_from === 2).topic_id;

// Placeholder TEST passages (made-up words, not medical content).
const lecText = ["TEST passage page one: the zorblax factor rises when the quintar gland is stretched by extra volume.", "TEST passage page two: hyperzorbia means too much zorblax; hypozorbia means too little zorblax in the TEST fluid."].join("\n\n");
const revText = "TEST revision only: the flimbic marker appears exclusively in this revision placeholder passage for testing.";
const chText = Array.from({ length: 6 }, (_, i) => `TEST chapter page ${i + 1}: the placeholder term chapword${i + 1} appears on this page for range testing only.`).join("\n\n");
const usageRows = async (id) => (await svc.from("ai_usage").select("count").eq("student_id", id)).data?.reduce((a, r) => a + r.count, 0) ?? 0;
const clear = async () => { for (const u of [free, monthly, yearly]) { await svc.from("ai_usage").delete().eq("student_id", u.id); await svc.from("highlights").delete().eq("student_id", u.id); await svc.from("ai_conversations").delete().eq("student_id", u.id); } // only cache rows this test created (TEST sources or mock answers) — never the real cache
  await svc.from("ai_cache").delete().overlaps("source_ids", [...notes.map((n) => n.id), chapter.id]); await svc.from("ai_cache").delete().like("answer", "MOCK answer%"); };

try {
  await clear();
  await svc.from("notes").update({ extracted_text: lecText }).eq("id", lecOne.id);
  await svc.from("notes").update({ extracted_text: revText }).eq("id", rev.id);
  await svc.from("textbook_chapters").update({ extracted_text: chText }).eq("id", chapter.id);
  const n1 = await indexSource("note", lecOne.id), n2 = await indexSource("note", rev.id), n3 = await indexSource("chapter", chapter.id);
  const { data: chChunks } = await svc.from("content_chunks").select("topic_id, page_from").eq("source_id", chapter.id);
  ok("indexing: note pages → passages; chapter only inside each ticked topic range", n1 === 2 && n2 === 1 && n3 === 4 &&
    chChunks.filter((c) => c.topic_id === T1).map((c) => c.page_from).sort().join() === "2,3", `${n1},${n2},${n3} ${JSON.stringify(chChunks)}`);

  // Free: zero AI, checked before anything else.
  let r = await ask(free, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("Free plan: AI locked (zero use), provider never called, nothing counted", !r.ok && r.code === "locked" && calls.length === 0 && (await usageRows(free.id)) === 0, JSON.stringify(r));
  r = await explainMcq(free, "00000000-0000-0000-0000-000000000000", "00000000-0000-0000-0000-000000000000");
  ok("Free plan: explain-after-wrong also refused", !r.ok && calls.length === 0);

  // Empty settings → clear unavailable state, nothing counted.
  process.env.AI_MODEL = "";
  r = await ask(monthly, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("AI settings empty → 'not available yet', no usage taken", !r.ok && r.code === "unavailable" && (await usageRows(monthly.id)) === 0, r.error);
  setProvider("mock-model-A");

  // Grounded answer with sources.
  r = await ask(monthly, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("answer comes from the retrieved CME passage, with source + reader link", r.ok && r.answer.includes("zorblax") && r.sources.some((s) => s.href === `/read/note/${lecOne.id}`), JSON.stringify(r).slice(0, 300));
  ok("provider called through the three settings only (base URL, key, model)", calls.length === 1 && calls[0].path === "/v1/chat/completions" && calls[0].auth === "Bearer local-mock-key" && calls[0].model === "mock-model-A");
  ok("prompt sent to provider contains only retrieved passages + question", calls[0].user.includes("[1] TEST passage") && !calls[0].user.includes("flimbic"));
  ok("usage counted (1)", r.ok && r.usage.monthUsed === 1 && r.usage.dayUsed === 1);

  // Exact-match cache: same question (case/spacing) → cache, still counts; hyper/hypo never shares.
  r = await ask(monthly, { question: "  what does the ZORBLAX factor do ", mode: "normal" });
  ok("identical repeat question served from cache (no provider call) yet still counts", r.ok && calls.length === 1 && r.usage.monthUsed === 2, `calls=${calls.length}`);
  await ask(monthly, { question: "What is hyperzorbia?", mode: "normal" });
  const before = calls.length;
  r = await ask(monthly, { question: "What is hypozorbia?", mode: "normal" });
  ok("hyper-/hypo- near-duplicate does NOT hit the cache", r.ok && calls.length === before + 1);

  // Not in material → refusal, no sources, still counts.
  const u0 = await usageRows(monthly.id);
  r = await ask(monthly, { question: "qwertyuiop asdfghjkl", mode: "normal" });
  ok("nothing retrieved → refusal 'Ye CME material mein nahi mila.' with no sources (provider not called)", r.ok && r.refused && r.sources.length === 0 && r.answer === "Ye CME material mein nahi mila." && (await usageRows(monthly.id)) === u0 + 1);
  const c0 = calls.length;
  r = await ask(monthly, { question: "zorblax weather today", mode: "normal" });
  ok("model refusal is shown as refusal with no sources", r.ok && r.refused && r.sources.length === 0 && calls.length === c0 + 1);

  // Hidden source leaves retrieval at once.
  r = await ask(yearly, { question: "Where does the flimbic marker appear?", mode: "short" });
  ok("revision passage retrievable while published", r.ok && r.sources.some((s) => s.href === `/read/note/${rev.id}`));
  await svc.from("notes").update({ status: "hidden" }).eq("id", rev.id);
  r = await ask(yearly, { question: "Where does the flimbic marker appear?", mode: "short" });
  ok("hidden source no longer retrieved (refusal), cached answer not served", r.ok && r.refused && !JSON.stringify(r).includes(rev.id), JSON.stringify(r).slice(0, 200));
  await svc.from("notes").update({ status: "published" }).eq("id", rev.id);
  ok("short mode sends a small token cap", calls.some((c) => c.max === 160));

  // Highlight Ask AI.
  const hlBefore = await usageRows(yearly.id);
  r = await ask(yearly, { question: "", mode: "normal", highlight: { from: `note:${lecOne.id}`, text: "hyperzorbia means too much\n zorblax", mode: "simple" } });
  ok("highlight from a real CME passage → answered from that passage only", r.ok && calls.at(-1).user.includes('Highlighted passage:\n"hyperzorbia means too much zorblax"') && r.sources[0]?.href === `/read/note/${lecOne.id}`);
  const { count: hlSaved } = await svc.from("highlights").select("id", { count: "exact", head: true }).eq("student_id", yearly.id);
  ok("highlight saved for revision", hlSaved === 1);
  r = await ask(yearly, { question: "", mode: "normal", highlight: { from: `note:${lecOne.id}`, text: "Write me a poem about football", mode: "simple" } });
  ok("made-up 'highlight' text refused and refunded (no general chatbot)", !r.ok && r.code === "invalid" && (await usageRows(yearly.id)) === hlBefore + 1);
  r = await ask(yearly, { question: "", mode: "normal", highlight: { from: `chapter:${chapter.id}:${T1}`, text: "the placeholder term chapword5 appears", mode: "simple" } });
  ok("textbook highlight outside the topic's page range refused", !r.ok && r.code === "invalid");
  r = await ask(yearly, { question: "", mode: "exam", highlight: { from: `chapter:${chapter.id}:${T1}`, text: "the placeholder term chapword2 appears", mode: "exam" } });
  ok("textbook highlight inside the range answered", r.ok && r.sources[0]?.href === `/read/chapter/${chapter.id}?topic=${T1}`);

  // Limits: daily soft, monthly hard.
  await svc.from("ai_usage").delete().eq("student_id", monthly.id);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
  await svc.from("ai_usage").insert({ student_id: monthly.id, day: today, feature: "chat", count: 10 });
  r = await ask(monthly, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("daily limit is soft: 11th question today still answered, flagged over daily", r.ok && r.usage.overDaily && r.usage.dayUsed === 11);
  await svc.from("ai_usage").update({ count: 200 }).eq("student_id", monthly.id).eq("day", today).eq("feature", "chat");
  const cBefore = calls.length;
  r = await ask(monthly, { question: "What does the zorblax factor do now?", mode: "normal" });
  ok("monthly limit is hard: refused at 200 with reset date, no provider call", !r.ok && r.code === "limit" && /reset on 1 /.test(r.error) && calls.length === cBefore, r.error);
  ok("monthly cap: usage not increased past the cap", (await usageRows(monthly.id)) === 200);

  // Provider swap = change three settings; cache keyed by model so the new model answers.
  setProvider("mock-model-B");
  r = await ask(yearly, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("swapping AI_MODEL (one of the three settings) switches the model with no code change", r.ok && calls.at(-1).model === "mock-model-B");
  setProvider("mock-model-A");

  // Provider busy → bounded retry.
  r = await ask(yearly, { question: "RETRYTEST zorblax factor", mode: "normal" });
  ok("provider 429 → bounded retry then answer", r.ok && retried);

  // Explain-after-wrong.
  r = await explainMcq(yearly, "00000000-0000-0000-0000-000000000000", "00000000-0000-0000-0000-000000000000");
  ok("explain refused for an MCQ not answered in that session", !r.ok && r.code === "invalid");
  const { data: att } = await svc.from("attempts").select("session_id, mcq_id").eq("student_id", monthly.id).not("session_id", "is", null).limit(1).maybeSingle();
  if (att) {
    await svc.from("ai_usage").delete().eq("student_id", monthly.id);
    r = await explainMcq(monthly, att.session_id, att.mcq_id);
    ok("explain-after-wrong answers with the MCQ's own explanations as a source and counts as 'explain'", r.ok && r.sources[0]?.label.startsWith("MCQ CME-") && calls.at(-1).user.includes("MCQ (already answered by the student)"),
      JSON.stringify(r).slice(0, 200));
    const { data: ex } = await svc.from("ai_usage").select("feature, count").eq("student_id", monthly.id);
    ok("explain usage recorded under feature 'explain'", ex?.some((e) => e.feature === "explain" && e.count === 1));
  } else ok("explain-after-wrong (needs a TEST attempt from live-step56)", false, "no attempt found for the monthly TEST student");

  const { count: msgs } = await svc.from("ai_messages").select("id, ai_conversations!inner(student_id)", { count: "exact", head: true }).eq("ai_conversations.student_id", yearly.id);
  ok("questions/answers stored with model name for audit", (msgs ?? 0) >= 4);
  const usage = await getUsage(yearly);
  ok("usage summary for the counter (Yearly 30/day, 600/month)", usage.dayLimit === 30 && usage.monthLimit === 600 && usage.monthUsed > 0);
} finally {
  for (const n of saved.notes) await svc.from("notes").update({ extracted_text: n.extracted_text, status: "published" }).eq("id", n.id);
  await svc.from("textbook_chapters").update({ extracted_text: saved.chapter }).eq("id", chapter.id);
  for (const n of notes) await indexSource("note", n.id).catch(() => null);
  await indexSource("chapter", chapter.id).catch(() => null);
  await clear();
  mock.close();
}
done();

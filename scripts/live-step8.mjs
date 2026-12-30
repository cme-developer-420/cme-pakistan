// Step 8 live proof: the real lib/ai/* server code against the real Supabase database, with a LOCAL
// mock OpenAI-compatible provider by default (set only through the three settings, exactly like a real
// provider). TEST content only; everything it changes is restored.
// Needs migrations 0014 + 0015 applied and `node scripts/live-seed.mjs` data present.
// Usage: node scripts/live-step8.mjs                      (local mock provider)
//        node scripts/live-step8.mjs --real [<swap-model>]   (the real provider from AI_API_KEY / AI_BASE_URL /
//        AI_MODEL in .env.local; optional second model on the same provider for the swap check; mock-only checks skipped)
import { createServer } from "node:http";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { env } from "./live-env.mjs";
import { createClient } from "@supabase/supabase-js";
import { ANON, PASS, SEED_TOPICS, URL_, svc, ok, done } from "./live-lib.mjs";
import { SEED } from "./live-seed.mjs";

for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) process.env[k] = env[k];
// mock run: keyword-only retrieval; --real: the real embeddings settings too (end-to-end)
for (const k of ["EMBEDDINGS_API_KEY", "EMBEDDINGS_BASE_URL", "EMBEDDINGS_MODEL"]) process.env[k] = process.argv.includes("--real") ? (env[k] ?? "") : "";
const root = pathToFileURL(process.cwd() + "/").href;
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@/lib/supabase/server") return { url: "data:text/javascript,export const createClient = async () => globalThis.asStudent", shortCircuit: true };
  if (spec.startsWith("@/")) return { url: ${JSON.stringify(root)} + spec.slice(2) + ".ts", shortCircuit: true };
  if (/^next\\/[a-z]+$/.test(spec)) return next(spec + ".js", ctx);
  return next(spec, ctx);
}`));

// Highlights are read with the student's own rights: a client signed in as the TEST Yearly student, so the real row policies decide.
globalThis.asStudent = createClient(URL_, ANON, { auth: { persistSession: false } });
{ const { error } = await globalThis.asStudent.auth.signInWithPassword({ email: "cme.seed.yearly@gmail.com", password: PASS }); if (error) throw error; }

// ---- provider: local mock (default) or the real one from the three settings; every request recorded ----
const REAL = process.argv.includes("--real");
const realModel = REAL ? env.AI_MODEL : null;
const swapModel = REAL ? process.argv[process.argv.indexOf("--real") + 1] ?? null : "mock-model-B";
if (REAL && !(env.AI_API_KEY && env.AI_BASE_URL && env.AI_MODEL)) { console.log("--real needs AI_API_KEY, AI_BASE_URL and AI_MODEL in .env.local."); process.exit(1); }
const calls = []; let retried = false;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("/chat/completions")) {
    const j = JSON.parse(init?.body ?? "{}");
    calls.push({ path: new URL(String(url)).pathname, auth: init?.headers?.authorization ?? "", model: j.model, user: j.messages?.[1]?.content ?? "", max: j.max_completion_tokens, effort: j.reasoning_effort, temperature: j.temperature });
  }
  const res = await realFetch(url, init);
  // real provider: show why a request was refused (the response body carries no secrets)
  if (REAL && !res.ok) console.log(`   provider ${res.status}:`, (await res.clone().text()).slice(0, 400));
  return res;
};
const mock = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const j = JSON.parse(body || "{}"); const user = j.messages?.[1]?.content ?? "";
    if (user.includes("RETRYTEST") && !retried) { retried = true; res.writeHead(429).end("{}"); return; }
    if (user.includes("BUSYTEST")) { res.writeHead(429).end(JSON.stringify({ error: { message: "quota exceeded" } })); return; }
    if (user.includes("NOEFFORTTEST") && j.reasoning_effort) { res.writeHead(400).end(JSON.stringify({ error: { message: "Unsupported parameter: 'reasoning_effort'" } })); return; }
    const p1 = /\[1\] (.*)/.exec(user)?.[1] ?? "";
    const content = /weather/i.test(user) ? "Ye CME material mein nahi mila.\nSOURCES: none" : `MOCK answer from passage 1: ${p1.slice(0, 80)}\nSOURCES: 1`;
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});
if (!REAL) await new Promise((r) => mock.listen(4011, "127.0.0.1", r));
const PRIMARY = REAL ? realModel : "mock-model-A";
const setProvider = (model) => REAL
  ? Object.assign(process.env, { AI_API_KEY: env.AI_API_KEY, AI_BASE_URL: env.AI_BASE_URL, AI_MODEL: model })
  : Object.assign(process.env, { AI_API_KEY: "local-mock-key", AI_BASE_URL: "http://127.0.0.1:4011/v1/", AI_MODEL: model });
if (REAL) console.log(`provider: real (AI_BASE_URL from .env.local), model ${realModel}${swapModel ? `, swap to ${swapModel}` : ""}`);
setProvider(PRIMARY);

const { ask, explainMcq, getUsage } = await import(root + "lib/ai/tutor.ts");
const { indexSource } = await import(root + "lib/ai/chunks.ts");

// ---- TEST data ----
const users = {}; for (let page = 1; ; page++) { const { data } = await svc.auth.admin.listUsers({ page, perPage: 1000 }); for (const u of data.users) for (const [k, e] of Object.entries(SEED)) if (u.email === e) users[k] = u.id; if (data.users.length < 1000) break; }
const V = (k, plan) => ({ id: users[k], email: SEED[k], name: "TEST", role: "student", year: "1st Year", plan });
const free = V("free", "free"), monthly = V("monthly", "monthly"), yearly = V("yearly", "yearly");
const { data: notes } = await svc.from("notes").select("id, title, kind, extracted_text, topic_id").in("topic_id", SEED_TOPICS);
const lecOne = notes.find((n) => n.title.includes("Master Notes — Topic One")), rev = notes.find((n) => n.kind === "revision");
const saved = { notes: notes.map((n) => ({ id: n.id, extracted_text: n.extracted_text })) };

// Placeholder TEST passages (made-up words, not medical content).
const lecText = ["TEST passage page one: the zorblax factor rises when the quintar gland is stretched by extra volume.", "TEST passage page two: hyperzorbia means too much zorblax; hypozorbia means too little zorblax in the TEST fluid."].join("\n\n");
const revText = "TEST revision only: the flimbic marker appears exclusively in this revision placeholder passage for testing.";
const usageRows = async (id) => (await svc.from("ai_usage").select("count").eq("student_id", id)).data?.reduce((a, r) => a + r.count, 0) ?? 0;
const clear = async () => { for (const u of [free, monthly, yearly]) { await svc.from("ai_usage").delete().eq("student_id", u.id); await svc.from("highlights").delete().eq("student_id", u.id); await svc.from("ai_conversations").delete().eq("student_id", u.id); } // only cache rows this test created (TEST sources or mock answers) — never the real cache
  await svc.from("ai_cache").delete().overlaps("source_ids", [...notes.map((n) => n.id)]); await svc.from("ai_cache").delete().like("answer", "MOCK answer%"); };

try {
  await clear();
  await svc.from("notes").update({ extracted_text: lecText }).eq("id", lecOne.id);
  await svc.from("notes").update({ extracted_text: revText }).eq("id", rev.id);
  const n1 = await indexSource(lecOne.id), n2 = await indexSource(rev.id);
  ok("indexing: Master and Revision Notes both become passages of their topic", n1 === 2 && n2 === 1, `${n1},${n2}`);

  // Free: zero AI, checked before anything else.
  let r = await ask(free, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("Free plan: AI locked (zero use), provider never called, nothing counted", !r.ok && r.code === "locked" && calls.length === 0 && (await usageRows(free.id)) === 0, JSON.stringify(r));
  r = await explainMcq(free, "00000000-0000-0000-0000-000000000000", "00000000-0000-0000-0000-000000000000");
  ok("Free plan: explain-after-wrong also refused", !r.ok && calls.length === 0);

  // Empty settings → clear unavailable state, nothing counted.
  process.env.AI_MODEL = "";
  r = await ask(monthly, { question: "What does the zorblax factor do?", mode: "normal" });
  ok("AI settings empty → 'not available yet', no usage taken", !r.ok && r.code === "unavailable" && (await usageRows(monthly.id)) === 0, r.error);
  setProvider(PRIMARY);

  // Grounded answer with sources.
  r = await ask(monthly, { question: "What does the zorblax factor do?", mode: "normal" });
  if (REAL) console.log("   answer:", r.ok ? r.answer.replace(/\s+/g, " ").slice(0, 200) : r.error);
  ok("answer comes from the retrieved CME passage, with source + reader link", r.ok && /zorblax|quintar/i.test(r.answer) && r.sources.some((s) => s.href === `/read/note/${lecOne.id}`), JSON.stringify(r).slice(0, 300));
  ok("provider called through the three settings only (base URL, key, model)", calls.length === 1 && calls[0].path.endsWith("/v1/chat/completions") && calls[0].auth === `Bearer ${process.env.AI_API_KEY}` && calls[0].model === PRIMARY);
  // keyword-only (mock run): unrelated passages never sent. With embeddings (--real) the nearest passages always come
  // back, so the check is that the matching passage is ranked first.
  ok(REAL ? "prompt sent to provider: the matching passage is [1]" : "prompt sent to provider contains only retrieved passages + question", /\[1\] TEST passage[^\n]*zorblax/i.test(calls[0].user) && (REAL || !calls[0].user.includes("flimbic")));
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
  const c1 = calls.length;
  r = await ask(monthly, { question: "qwertyuiop asdfghjkl", mode: "normal" });
  ok("nothing retrieved → English refusal 'This is not in the CME material.' with no sources (provider not called)", r.ok && r.refused && r.sources.length === 0 && r.answer === "This is not in the CME material." && (await usageRows(monthly.id)) === u0 + 1);
  r = await ask(monthly, { question: "qwertyuiop ka matlab kya hai", mode: "normal" });
  const r2 = await ask(monthly, { question: "qwertyuiop کیا ہے؟", mode: "normal" });
  // with embeddings something is always retrieved, so the model itself must refuse — in the same language
  ok("refusal follows the question's language: Roman Urdu and Urdu script", r.answer === "Ye CME material mein nahi mila." && r2.answer === "یہ CME material میں نہیں ملا۔" && (REAL || calls.length === c1), `${r.answer} | ${r2.answer}`);
  const c0 = calls.length;
  r = await ask(monthly, { question: "zorblax weather today", mode: "normal" });
  if (REAL) console.log("   answer:", r.ok ? r.answer.replace(/\s+/g, " ").slice(0, 200) : r.error);
  ok("model refusal is shown as refusal with no sources", r.ok && r.refused && r.sources.length === 0 && calls.length === c0 + 1);

  // Hidden source leaves retrieval at once.
  r = await ask(yearly, { question: "Where does the flimbic marker appear?", mode: "short" });
  ok("revision passage retrievable while published", r.ok && r.sources.some((s) => s.href === `/read/note/${rev.id}`));
  await svc.from("notes").update({ status: "hidden" }).eq("id", rev.id);
  r = await ask(yearly, { question: "Where does the flimbic marker appear?", mode: "short" });
  ok("hidden source no longer retrieved and its cached answer not served", r.ok && !JSON.stringify(r).includes(rev.id) && !/flimbic/i.test(r.answer), JSON.stringify(r).slice(0, 200));
  await svc.from("notes").update({ status: "published" }).eq("id", rev.id);
  // A hidden topic takes its notes out of the AI as well, without touching the notes.
  await svc.from("topics").update({ status: "hidden" }).eq("id", rev.topic_id);
  try { r = await ask(yearly, { question: "Where does the flimbic marker appear today?", mode: "short" }); } finally { await svc.from("topics").update({ status: "active" }).eq("id", rev.topic_id); }
  ok("notes of a hidden topic are not retrieved", r.ok && !JSON.stringify(r).includes(rev.id) && !/flimbic/i.test(r.answer), JSON.stringify(r).slice(0, 200));
  ok("short mode sends its own token ceiling", calls.some((c) => c.max === 2000));
  ok("requests ask for reasoning effort 'low' and send no temperature", calls.length > 0 && calls.every((c) => c.effort === "low" && c.temperature === undefined));

  // Highlight Ask AI.
  const hlBefore = await usageRows(yearly.id);
  r = await ask(yearly, { question: "", mode: "normal", highlight: { from: `note:${lecOne.id}`, text: "hyperzorbia means too much\n zorblax", mode: "simple" } });
  ok("highlight from a real CME passage → answered from that passage only", r.ok && calls.at(-1).user.includes('Highlighted passage:\n"hyperzorbia means too much zorblax"') && r.sources[0]?.href === `/read/note/${lecOne.id}`);
  const { count: hlSaved } = await svc.from("highlights").select("id", { count: "exact", head: true }).eq("student_id", yearly.id);
  ok("highlight saved for revision", hlSaved === 1);
  r = await ask(yearly, { question: "", mode: "normal", highlight: { from: `note:${lecOne.id}`, text: "Write me a poem about football", mode: "simple" } });
  ok("made-up 'highlight' text refused and refunded (no general chatbot)", !r.ok && r.code === "invalid" && (await usageRows(yearly.id)) === hlBefore + 1);
  r = await ask(yearly, { question: "", mode: "exam", highlight: { from: `note:${rev.id}`, text: "the flimbic marker appears exclusively", mode: "exam" } });
  ok("highlight in Revision Notes answered, with those notes as the source", r.ok && r.sources[0]?.href === `/read/note/${rev.id}` && /Revision Notes/.test(r.sources[0].label), JSON.stringify(r.sources));
  r = await ask(yearly, { question: "", mode: "normal", highlight: { from: `chapter:${rev.id}:${rev.topic_id}`, text: "the flimbic marker appears", mode: "simple" } });
  ok("a source that is not a note is refused", !r.ok && r.code === "invalid");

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
  if (swapModel) {
    setProvider(swapModel);
    r = await ask(yearly, { question: "What does the zorblax factor do?", mode: "normal" });
    ok(`swapping AI_MODEL (one of the three settings) switches to ${swapModel} with no code change`, r.ok && calls.at(-1).model === swapModel, r.ok ? "" : r.error);
    setProvider(PRIMARY);
  }
  if (!REAL) { // Provider busy → bounded retry (mock only).
    r = await ask(yearly, { question: "RETRYTEST zorblax factor", mode: "normal" });
    ok("provider 429 → bounded retry then answer", r.ok && retried);
    const c0 = calls.length;
    r = await ask(yearly, { question: "NOEFFORTTEST zorblax factor", mode: "normal" });
    ok("a model that rejects reasoning_effort is asked again without it (no code change to swap)", r.ok && calls.length - c0 === 2 && calls.at(-2).effort === "low" && calls.at(-1).effort === undefined, r.ok ? "" : r.error);
    // Provider keeps refusing (rate/quota limit) → honest message, not counted, Admin Home problem.
    const since = new Date().toISOString();
    const before = await usageRows(yearly.id);
    r = await ask(yearly, { question: "BUSYTEST zorblax factor", mode: "normal" });
    ok("provider keeps refusing → honest capacity message, question not counted", !r.ok && r.code === "busy" && /capacity/.test(r.error) && /not counted/.test(r.error) && (await usageRows(yearly.id)) === before, r.error);
    const { connectionStatus } = await import(root + "lib/admin/status.ts");
    ok("provider refusal shows as AI: Problem on Admin Home", (await connectionStatus()).ai === "error");
    await svc.from("ops_log").delete().eq("kind", "ai_provider").gte("created_at", since);
  }

  // Explain-after-wrong.
  r = await explainMcq(yearly, "00000000-0000-0000-0000-000000000000", "00000000-0000-0000-0000-000000000000");
  ok("explain refused for an MCQ not answered in that session", !r.ok && r.code === "invalid");
  // Own fixture: a TEST session where the monthly student answered one seed MCQ wrong (removed below).
  const { data: seedMcq } = await svc.from("mcqs").select("id, topic_id, mcq_options(id, is_correct)").like("stem", "TEST seed%").eq("status", "published").limit(1).single();
  const wrongOpt = seedMcq.mcq_options.find((o) => !o.is_correct).id;
  const { data: sess } = await svc.from("quiz_sessions").insert({ student_id: monthly.id, area: "qbank", mode: "tutor", config: { test: "live-step8" }, question_ids: [seedMcq.id], answers: { [seedMcq.id]: wrongOpt } }).select("id").single();
  await svc.from("attempts").insert({ student_id: monthly.id, mcq_id: seedMcq.id, topic_id: seedMcq.topic_id, chosen_option_id: wrongOpt, is_correct: false, mode: "tutor", area: "qbank", session_id: sess.id });
  try {
    await svc.from("ai_usage").delete().eq("student_id", monthly.id);
    r = await explainMcq(monthly, sess.id, seedMcq.id);
    ok("explain-after-wrong answers with the MCQ's own explanations as a source and counts as 'explain'", r.ok && r.sources[0]?.label.startsWith("MCQ CME-") && calls.at(-1).user.startsWith("CME material:\nMCQ with the explanations written by the CME team"),
      JSON.stringify(r).slice(0, 200));
    const { data: ex } = await svc.from("ai_usage").select("feature, count").eq("student_id", monthly.id);
    ok("explain usage recorded under feature 'explain'", ex?.some((e) => e.feature === "explain" && e.count === 1));
  } finally {
    await svc.from("attempts").delete().eq("session_id", sess.id);
    await svc.from("quiz_sessions").delete().eq("id", sess.id);
  }

  const { count: msgs } = await svc.from("ai_messages").select("id, ai_conversations!inner(student_id)", { count: "exact", head: true }).eq("ai_conversations.student_id", yearly.id);
  ok("questions/answers stored with model name for audit", (msgs ?? 0) >= 4);
  const usage = await getUsage(yearly);
  ok("usage summary for the counter (Yearly 30/day, 600/month)", usage.dayLimit === 30 && usage.monthLimit === 600 && usage.monthUsed > 0);
} finally {
  for (const n of saved.notes) await svc.from("notes").update({ extracted_text: n.extracted_text, status: "published" }).eq("id", n.id);
  for (const n of notes) await indexSource(n.id).catch(() => null);
  await clear();
  if (!REAL) mock.close();
}
done();

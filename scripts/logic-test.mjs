// Pure-logic tests for progress rules (completion, rollups, streak at PKT midnight, weak topics).
// Runs the real lib/student/progress.ts with Node's built-in type stripping; React's cache and the
// Supabase server client are stubbed because only the pure functions are exercised.
// Usage: npm run test:logic
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { test } from "node:test";

const root = pathToFileURL(process.cwd() + "/").href;
const hooks = `
const root = ${JSON.stringify(root)};
const stubs = {
  react: "export const cache = (f) => f;",
  "@/lib/supabase/server": "export const createClient = () => { throw new Error('not used in logic tests'); };",
  "@/lib/auth/session": "export const requireViewer = () => { throw new Error('not used in logic tests'); };",
  "@/lib/supabase/admin": "export const createAdminClient = () => { throw new Error('not used in logic tests'); };",
};
export async function resolve(spec, ctx, next) {
  if (stubs[spec] !== undefined) return { url: "data:text/javascript," + encodeURIComponent(stubs[spec]), shortCircuit: true };
  if (spec.startsWith("@/")) return { url: root + spec.slice(2) + ".ts", shortCircuit: true };
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks));

const P = await import(root + "lib/student/progress.ts");
const S = await import(root + "lib/student/scope.ts");
const V = await import(root + "lib/auth/validate.ts");
const T = await import(root + "lib/time.ts");
const A = await import(root + "lib/ai/prompt.ts");
const C = await import(root + "lib/ai/chunks.ts");

// Minimal catalog: one block → module → subject → three topics with different published resources.
const counts = { t1: { masters: 1, notes: 2, mcqs: 5 }, t2: { masters: 0, notes: 1, mcqs: 3 }, t3: { masters: 0, notes: 0, mcqs: 0 } };
const cat = {
  blocks: [{ id: "b", title: "Block A" }], modules: [{ id: "m", block_id: "b", title: "Blood" }],
  subjects: [{ id: "s", module_id: "m", title: "Physiology" }],
  topics: ["t1", "t2", "t3"].map((id) => ({ id, subject_id: "s", title: id })),
  countOf: (id) => counts[id],
};
const row = (topic_id, o = {}) => [topic_id, { topic_id, notes_done: false, mcqs_done: false, mcqs_attempted: 0, attempts_total: 0, attempts_correct: 0, completed_at: null, ...o }];

test("topic done needs notes AND MCQs", () => {
  assert.equal(P.topicState(cat, new Map([row("t1", { mcqs_done: true, mcqs_attempted: 5 })]), "t1"), "in_progress");
  assert.equal(P.topicState(cat, new Map([row("t1", { notes_done: true })]), "t1"), "in_progress");
  assert.equal(P.topicState(cat, new Map([row("t1", { notes_done: true, mcqs_done: true })]), "t1"), "done");
  assert.equal(P.topicState(cat, new Map(), "t1"), "not_started");
});
test("missing resource type (coming soon) does not block completion", () => {
  assert.equal(P.topicState(cat, new Map([row("t2", { mcqs_done: true, mcqs_attempted: 3 })]), "t2"), "done");
});
test("topic with nothing published is never done", () => {
  assert.equal(P.topicState(cat, new Map([row("t3", { notes_done: true, mcqs_done: true })]), "t3"), "not_started");
});
test("block, module, subject and total are counted from the same topics", () => {
  const rows = new Map([row("t1", { notes_done: true, mcqs_done: true }), row("t2")]), all = S.summary(cat, rows, ["t1", "t2", "t3"]);
  assert.deepEqual([all.done, all.topics, all.pct], [1, 3, 33]);
  for (const at of [{ block: "b" }, { module: "m" }, { subject: "s" }]) assert.deepEqual(S.summary(cat, rows, S.idsIn(cat, at)), all);
});
test("a little is never 0%, almost everything is never 100%", () => {
  assert.equal(P.pctOf(1, 400), 1); assert.equal(P.pctOf(399, 400), 99); assert.equal(P.pctOf(400, 400), 100); assert.equal(P.pctOf(0, 0), 0);
});
test("answers of chosen days add up, and no answers is not 0% right", () => {
  const rows = [{ day: "2026-12-22", topic_id: "t1", answered: 3, correct: 1, seconds: 30 }, { day: "2026-12-23", topic_id: "t1", answered: 1, correct: 1, seconds: 5 }];
  assert.deepEqual(P.answersOn(rows, ["2026-12-22", "2026-12-23"]), { answered: 4, correct: 2, seconds: 35, pct: 50 });
  assert.deepEqual(P.answersOn(rows, ["2026-12-01"]), { answered: 0, correct: 0, seconds: 0, pct: null });
});
test("WhatsApp link: country code added, no link without a real number", () => {
  for (const n of ["0300 1234567", "+92 300 1234567", "923001234567", "0092-300-1234567", "+92 0300 1234567", "3001234567"]) assert.equal(V.whatsAppUrl(n), "https://wa.me/923001234567", n);
  assert.equal(V.whatsAppUrl("+44 7700 900123"), "https://wa.me/447700900123");
  for (const n of ["", null, undefined, "12", "to follow"]) assert.equal(V.whatsAppUrl(n), null);
});
test("PKT date flips at Pakistan midnight, not UTC", () => {
  assert.equal(T.pktDate(new Date("2026-12-18T18:59:59Z")), "2026-12-18"); // 23:59:59 PKT
  assert.equal(T.pktDate(new Date("2026-12-18T19:00:00Z")), "2026-12-19"); // 00:00 PKT
  assert.equal(T.pktMonthStart(new Date("2026-12-31T19:00:00Z")), "2027-01-01");
});
test("streak: today not yet active keeps yesterday's run; a gap breaks it", () => {
  const s = P.computeStreak(new Set(["2026-12-16", "2026-12-17", "2026-12-18"]), "2026-12-19");
  assert.equal(s.current, 3); assert.equal(s.activeToday, false);
  assert.equal(P.computeStreak(new Set(["2026-12-16", "2026-12-17"]), "2026-12-19").current, 0);
  const b = P.computeStreak(new Set(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-18", "2026-12-19"]), "2026-12-19");
  assert.equal(b.current, 2); assert.equal(b.best, 4); assert.equal(b.week.length, 7);
});
test("weak topics: ≥5 distinct questions and <60% of attempts right (precomputed counters)", () => {
  const rows = new Map([
    row("w", { mcqs_attempted: 5, attempts_total: 6, attempts_correct: 2 }),
    row("few", { mcqs_attempted: 2, attempts_total: 2, attempts_correct: 0 }),
    row("ok", { mcqs_attempted: 5, attempts_total: 5, attempts_correct: 3 }),
    row("none", {}),
  ]);
  const s = P.attemptStats(rows);
  assert.equal(s.attempts, 13); assert.equal(s.correct, 5); assert.equal(s.wrong, 8); assert.equal(s.distinct, 12); assert.equal(s.accuracy, 38);
  assert.deepEqual(s.weak.map((w) => [w.topicId, w.pct]), [["w", 33]]); // "few" < 5 questions; "ok" = 60% is not weak
  assert.equal(P.attemptStats(new Map()).accuracy, 0);
});

// ---- AI rules (lib/ai/prompt.ts, lib/ai/chunks.ts) ----
const key = (question, o = {}) => A.cacheKey({ feature: "chat", question, mode: "normal", context: "all", sources: ["note:a:t:1:1"], model: "m", scope: "paid", ...o });
test("exact-match cache: hyper vs hypo never share a key; only case/spacing/trailing ? are normalised", () => {
  assert.notEqual(key("What causes hyperkalemia?"), key("What causes hypokalemia?"));
  assert.notEqual(key("hypertension kya hai"), key("hypotension kya hai"));
  assert.equal(key("What causes  Hyperkalemia?"), key("what causes hyperkalemia"));
  assert.notEqual(key("causes of anaemia"), key("anaemia causes")); // word order kept — no fuzzy matching
});
test("cache key changes with sources/version, model, prompt mode and entitlement scope", () => {
  const base = key("q1");
  assert.notEqual(base, key("q1", { sources: ["note:a:t:2:1"] }));
  assert.notEqual(base, key("q1", { model: "other" }));
  assert.notEqual(base, key("q1", { mode: "short" }));
  assert.notEqual(base, key("q1", { scope: "free" }));
  assert.equal(key("q1", { sources: ["x", "y"] }), key("q1", { sources: ["y", "x"] }));
});
test("keyword terms are tsquery-safe (no operators/injection), stopwords dropped", () => {
  const t = A.keywordTerms("What is the role of BNP? ) | ! & :* drop table; hyper-kalemia");
  assert.match(t, /^[a-z0-9:* |]+$/);
  assert.ok(t.includes("role") && t.includes("bnp") && t.includes("hyper") && t.includes("kalemia:*"));
  assert.ok(!/\bwhat\b|\bthe\b/.test(t));
  assert.equal(A.keywordTerms("?? !!"), "");
});
test("language detection: English, Roman Urdu, Urdu script (medical terms in English inside Urdu)", () => {
  assert.equal(A.detectLanguage("nephrotic aur nephritic mein farq batao"), "roman-urdu");
  assert.equal(A.detectLanguage("What is orthopnoea?"), "en");
  assert.equal(A.detectLanguage("heart failure میں BNP کیوں بڑھتا ہے؟"), "urdu");
  assert.equal(A.refusalFor("What is diabetes?"), A.REFUSALS.en);
  assert.equal(A.refusalFor("diabetes ki wajah kya hai"), A.REFUSALS["roman-urdu"]);
  assert.equal(A.refusalFor("diabetes کی وجہ کیا ہے؟"), A.REFUSALS.urdu);
  assert.ok(A.isRefusal(A.REFUSALS.urdu) && !A.isRefusal("BNP rises."));
});
test("answer parsing: SOURCES line stripped and validated; refusal detected", () => {
  const p = A.parseAnswer("BNP rises in heart failure.\nIt comes from stretched ventricles.\nSOURCES: 2, 9, 2", 3);
  assert.equal(p.answer, "BNP rises in heart failure.\nIt comes from stretched ventricles.");
  assert.deepEqual(p.used, [2]); assert.equal(p.refused, false);
  const r = A.parseAnswer("Ye CME material mein nahi mila.\nSOURCES: none", 3);
  assert.equal(r.refused, true); assert.equal(r.answer, A.REFUSALS["roman-urdu"]); assert.deepEqual(r.used, []);
  const e = A.parseAnswer("This is not in the CME material. Please see a doctor.\nSOURCES: none", 3);
  assert.equal(e.refused, true); assert.equal(e.answer, A.REFUSALS.en + " " + A.SEE_DOCTOR.en);
  const u = A.parseAnswer("یہ CME material میں نہیں ملا۔\nSOURCES: none", 3);
  assert.equal(u.refused, true); assert.equal(u.answer, A.REFUSALS.urdu);
  assert.equal(A.parseAnswer("No sources line here.", 2).used, null);
  // marker at the end of the last line (seen from gpt-6-luna) is stripped too
  const i = A.parseAnswer("Left mein lungs, right mein body. SOURCES: 1", 2);
  assert.equal(i.answer, "Left mein lungs, right mein body."); assert.deepEqual(i.used, [1]);
  // the word "sources" inside the answer text is not a marker
  assert.equal(A.parseAnswer("The sources: of BNP are the ventricles.", 2).used, null);
});
test("each request states the reply language detected from the question", () => {
  const msg = (q) => A.buildMessages({ question: q, mode: "exam", passages: [{ n: 1, text: "P" }] })[1].content;
  assert.match(msg("Heart failure ke sirf exam points do."), /Reply language: Roman Urdu/);
  assert.match(msg("Give exam points on heart failure."), /Reply language: English\./);
  assert.match(msg("heart failure میں BNP کیوں بڑھتا ہے؟"), /Reply language: Urdu script/);
});
test("prompt carries the material-only rule, refusal sentence and mode line", () => {
  const m = A.buildMessages({ question: "Short mein batao", mode: "short", passages: [{ n: 1, text: "Passage text" }] });
  assert.ok(Object.values(A.REFUSALS).every((x) => m[0].content.includes(x)) && m[0].content.includes("ONLY from") && m[0].content.includes("Never diagnose"));
  assert.ok(m[0].content.includes("same language and script") && m[0].content.includes("medical terms in English"));
  assert.ok(m[1].content.includes("[1] Passage text") && m[1].content.includes("2 sentences maximum"));
});
test("a SOURCES line that names the question itself is taken off the answer too", () => {
  for (const [raw, used] of [["C is correct. SOURCES: CME-1165", []], ["C is correct.\nSOURCES: MCQ CME-1165, 2", [2]], ["C is correct.\nSOURCES: [1], [3]", [1, 3]]]) assert.deepEqual(A.parseAnswer(raw, 3), { answer: "C is correct.", used, refused: false });
});
test("explain my mistake: the team's explanations are CME material by themselves, and notes only add to them", () => {
  const mcq = "CME-1: Stem\nA. One — correct. Team explanation: Because.\nStudent chose: B", ask = (passages) => A.buildMessages({ question: "Why is A correct?", mode: "normal", passages, mcq })[1].content;
  for (const text of [ask([]), ask([{ n: 1, text: "A note." }])]) { const [material, rule] = text.split("\n\nThe team's explanations"); assert.ok(material.startsWith("CME material:") && material.includes("Team explanation: Because.")); assert.match(rule, /enough to answer/); }
  assert.ok(ask([{ n: 1, text: "A note." }]).includes("[1] A note.") && !A.buildMessages({ question: "Q", mode: "normal", passages: [] })[1].content.includes("enough to answer"));
});
test("highlight match ignores spacing/case/soft hyphens but not different words", () => {
  assert.ok(A.squash("BNP is released from\nstretched  ventricles").includes(A.squash("bnp is released from stretched ventricles")));
  assert.ok(!A.squash("BNP is released from stretched ventricles").includes(A.squash("ANP is released")));
});
test("chunking: pages split at sentence ends under 1200 chars, tiny pages skipped", () => {
  assert.deepEqual(C.splitPage("short"), []);
  const long = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} about cardiac physiology.`).join(" ");
  const parts = C.splitPage(long);
  assert.ok(parts.length >= 2 && parts.every((x) => x.length <= 1200) && parts.join(" ") === long);
  assert.deepEqual(C.pagesOf("p1 text\n\np2 text"), ["p1 text", "p2 text"]);
});

// ---- FSRS-5 and the study planner ----
const F = await import(root + "lib/student/fsrs.ts");
const PL = await import(root + "lib/student/plan-days.ts");
test("FSRS: a new card gets the published first stabilities; 90% recall when t = S", () => {
  const o = F.outcomes(null, 0);
  assert.deepEqual([1, 2, 3, 4].map((g) => o[g].stability), [0.40255, 1.18385, 3.173, 15.69105]);
  assert.deepEqual([1, 2, 3, 4].map((g) => o[g].days), [0, 1, 3, 16]);
  assert.ok(Math.abs(o[1].difficulty - 7.1949) < 1e-9); assert.ok(Math.abs(F.recall(12, 12) - 0.9) < 1e-9);
});
test("FSRS: worked example, Good after 3 days, checked by hand from the formulas", () => {
  const s = 3.173, d = 5.2824, r = (1 + (19 / 81) * (3 / s)) ** -0.5;
  const want = s * (Math.exp(1.54575) * (11 - d) * s ** -0.1192 * (Math.exp(1.01925 * (1 - r)) - 1) + 1);
  const got = F.outcomes({ stability: s, difficulty: d }, 3)[3];
  assert.ok(Math.abs(got.stability - want) < 1e-9 && got.days > 3, `${got.stability} ${want}`);
});
test("FSRS: Hard ≤ Good < Easy, Again never raises stability, difficulty stays in 1..10, over many states", () => {
  for (const s of [0.02, 0.4, 3, 20, 400, 9000]) for (const d of [1, 3.3, 7, 10]) for (const t of [0, 1, 4, 60, 900]) {
    const o = F.outcomes({ stability: s, difficulty: d }, t);
    assert.ok(o[2].days <= o[3].days && o[3].days < o[4].days && o[1].days === 0);
    if (t >= 1) assert.ok(o[1].stability <= s + 1e-9);
    for (const g of [1, 2, 3, 4]) assert.ok(o[g].difficulty >= 1 && o[g].difficulty <= 10 && Number.isFinite(o[g].stability) && o[g].stability > 0);
  }
});
test("planner: every topic once, only on study days, days evenly filled", () => {
  const topics = Array.from({ length: 17 }, (_, i) => ({ id: `t${i}`, subject: `s${i % 3}` })), days = PL.daysBetween("2027-01-01", "2027-01-07").filter((d) => d !== "2027-01-03");
  const items = PL.spread(topics, days, "mixed");
  assert.equal(items.length, 17); assert.equal(new Set(items.map((i) => i.topic_id)).size, 17); assert.ok(items.every((i) => days.includes(i.day)));
  const per = days.map((d) => items.filter((i) => i.day === d).length); assert.ok(Math.max(...per) - Math.min(...per) <= 1);
});
test("planner: one subject a day, and it says no when there are fewer days than subjects", () => {
  const topics = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, subject: `s${i % 3}` })), subj = (id) => topics.find((t) => t.id === id).subject;
  const items = PL.spread(topics, ["d1", "d2", "d3", "d4"], "single");
  for (const d of ["d1", "d2", "d3", "d4"]) assert.ok(new Set(items.filter((i) => i.day === d).map((i) => subj(i.topic_id))).size <= 1);
  assert.equal(PL.spread(topics, ["d1", "d2"], "single"), null);
});

// ---- Word import ----
const { readDocx } = await import(root + "lib/admin/docx.ts"), { parseMcqs } = await import(root + "lib/admin/word.ts"), { makeDocx, question, drawing } = await import(root + "scripts/make-docx.mjs");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const word = (lines, numbering) => parseMcqs(readDocx(new Uint8Array(makeDocx(lines, numbering)))), one = (stem, o) => word(question(1, stem, o))[0], run = (xml) => ({ xml: `<w:p>${xml}</w:p>` }), t = (s) => `<w:r><w:t xml:space="preserve">${s}</w:t></w:r>`;
test("Word: every part of the template lands in its field", () => {
  const [q, second] = word(["Notes above are ignored", ...question(1, "First?", { picture: PNG, diagram: PNG }), "", ...question(2, "Second?", { answer: "D", why: { A: "a", B: "b", C: "c" } })]);
  assert.deepEqual([q.name, q.stem, q.correct, q.keyPoint, q.problems], ["Q1", "First?", "B", "the key point", []]);
  assert.deepEqual(q.options.map((o) => [o.label, o.text, o.explanation, o.is_correct]), [["A", "one", "why not A", false], ["B", "two", "why B is right", true], ["C", "three", "why not C", false], ["D", "four", "why not D", false]]);
  assert.ok(q.stemPicture && q.picture && !second.stemPicture && !second.picture); assert.equal(second.correct, "D"); assert.deepEqual(second.problems, []);
});
test("Word: what is missing is named", () => {
  const says = (o, re) => assert.ok(one("S?", o).problems.some((p) => re.test(p)), `${re} in ${one("S?", o).problems}`);
  says({ answer: "" }, /answer is missing/); says({ answer: "B and C" }, /one letter/); says({ answer: "E" }, /no option E/); says({ options: ["one", "two"] }, /Option C, D is missing/); says({ options: [] }, /options A to D are missing/);
  says({ explanation: "" }, /explanation is missing/); says({ why: { A: "a" } }, /Why C, D are wrong is missing/); says({ why: { A: "a", B: "b", C: "c", D: "d" } }, /B is the answer, but/); assert.deepEqual(one("S?", { key: "x".repeat(3000) }).problems, []); // no length limit
  assert.deepEqual(one("S?", { key: "" }).problems, []); // a key point is optional
});
test("Word: a picture in the wrong place, two pictures, shapes and equations are never dropped in silence", () => {
  const q = question(1, "S?"), at = (i, x) => word([...q.slice(0, i), ...x, ...q.slice(i)])[0].problems.join();
  assert.match(at(3, [{ png: PNG }]), /outside the question and the explanation/); assert.match(at(1, [{ png: PNG }, { png: PNG }]), /more than one picture/);
  assert.match(at(7, [run("<w:r><w:drawing><wps:wsp></wps:wsp></w:drawing></w:r>")]), /made of shapes/); assert.match(at(7, [run("<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>")]), /equation/); assert.match(at(7, [run(`<w:r>${drawing("gone")}</w:r>`)]), /only linked/);
});
test("Word: letters that Word itself puts in front (automatic lists) are read", () => {
  const li = (s) => run(`<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>${t(s)}`), q = question(1, "S?");
  const r = word([q[0], ...["one", "two", "three", "four"].map(li), ...q.slice(5)], '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>')[0];
  assert.deepEqual([r.options.map((o) => o.text), r.problems], [["one", "two", "three", "four"], []]);
});
test("Word: raised characters keep their meaning, deleted text stays out, lines and symbols are read", () => {
  const up = (s) => `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>${s}</w:t></w:r>`, q = question(1, "S?");
  const r = word([run(`${t("Q1. 10")}${up("6")}${t(" Ca")}${up("2+")}<w:del><w:r><w:delText>gone</w:delText></w:r></w:del>${t(" &lt; 5 ")}<w:r><w:sym w:font="Symbol" w:char="F061"/></w:r>`), ...q.slice(1, 6), run(`${t("Explanation: first")}<w:r><w:br/><w:t>second</w:t></w:r>`), ...q.slice(7)])[0];
  assert.equal(r.stem, "10⁶ Ca²⁺ < 5 α"); assert.equal(r.options[1].explanation, "first\nsecond"); assert.deepEqual(r.problems, []);
});
test("Word: a question whose number lost its dot is still its own question, and text that looks like a part stays text", () => {
  const two = question(2, "Second?"); two[0] = "Q2 Second?"; const r = word([...question(1, "First?", { explanation: "see below" }).flatMap((l) => (typeof l === "string" && l.startsWith("Explanation") ? [l, "Answer: B is what the graph shows", "A. fumigatus is a fungus"] : [l])), ...two]);
  assert.equal(r.length, 2); assert.equal(r[1].stem, "Second?"); assert.deepEqual(r[0].problems, []); assert.match(r[0].options[1].explanation, /Answer: B is what the graph shows\nA\. fumigatus/);
});
test("Word: an old .doc or another file is refused in words", () => {
  assert.throws(() => readDocx(new Uint8Array([0xd0, 0xcf, 1, 2])), /old \.doc/); assert.throws(() => readDocx(new Uint8Array([1, 2, 3])), /not a Word document/);
});
test("Word: the template people download is read without a problem", async () => {
  const [q, ...more] = parseMcqs(readDocx(new Uint8Array((await import("node:fs")).readFileSync("lib/admin/mcq-template.docx"))));
  assert.deepEqual([more.length, q.problems, !!q.picture, q.correct, q.options.length, !!q.keyPoint], [0, [], true, "B", 4, true]);
});
test("flashcards: new cards a day by plan", async () => {
  const { PLAN_CONFIG } = await import(root + "lib/plans.ts"); assert.deepEqual([PLAN_CONFIG.free, PLAN_CONFIG.monthly, PLAN_CONFIG.yearly].map((p) => p.newCardsDaily), [0, 15, 30]);
});

test("students: what the team publishes is shown whatever its title; only rows of the automated checks are kept back, by ID", async () => {
  const { SEED_MOCK, SEED_TOPICS, TEST_ID, showsTo } = await import(root + "lib/student/test-content.ts"), team = "3d525fd5-4442-4cd3-8592-9a66f9da6c1d";
  assert.equal(showsTo.length, 2); // the title is not even asked for
  assert.ok(showsTo("student@example.com", team));
  for (const id of [...SEED_TOPICS, SEED_MOCK, `${TEST_ID}-0000-4000-8000-000000000000`]) { assert.ok(!showsTo("student@example.com", id)); assert.ok(showsTo("cme.live.x@gmail.com", id)); }
});

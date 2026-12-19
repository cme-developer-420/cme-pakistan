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
};
export async function resolve(spec, ctx, next) {
  if (stubs[spec] !== undefined) return { url: "data:text/javascript," + encodeURIComponent(stubs[spec]), shortCircuit: true };
  if (spec.startsWith("@/")) return { url: root + spec.slice(2) + ".ts", shortCircuit: true };
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks));

const P = await import(root + "lib/student/progress.ts");
const T = await import(root + "lib/time.ts");

// Minimal catalog: one block → module → subject → three topics with different published resources.
const counts = { t1: { lectures: 1, textbooks: 0, mcqs: 5 }, t2: { lectures: 0, textbooks: 0, mcqs: 3 }, t3: { lectures: 0, textbooks: 0, mcqs: 0 } };
const cat = {
  blocks: [{ id: "b", title: "Block A" }], modules: [{ id: "m", block_id: "b", title: "Blood" }],
  subjects: [{ id: "s", module_id: "m", title: "Physiology" }],
  topics: ["t1", "t2", "t3"].map((id) => ({ id, subject_id: "s", title: id })),
  countOf: (id) => counts[id],
};
const row = (topic_id, o = {}) => [topic_id, { topic_id, notes_done: false, mcqs_done: false, mcqs_attempted: 0, completed_at: null, ...o }];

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
test("rollup percentages through block/module/subject", () => {
  const tree = P.trackerTree(cat, new Map([row("t1", { notes_done: true, mcqs_done: true }), row("t2")]));
  assert.deepEqual(tree.total, { done: 1, total: 3, pct: 33 });
  assert.equal(tree.blocks[0].pct, 33);
  assert.equal(tree.blocks[0].modules[0].subjects[0].done, 1);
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
test("weak topics: ≥5 distinct questions and <60% on latest attempt", () => {
  const a = (mcq_id, topic_id, is_correct, assisted = false) => ({ mcq_id, topic_id, is_correct, assisted, created_at: "" });
  // newest first: q1 latest is right, earlier wrong — latest counts for topic accuracy, all count for totals.
  const rows = [a("q1", "w", true), a("q1", "w", false), a("q2", "w", false), a("q3", "w", false), a("q4", "w", false), a("q5", "w", true, true),
    a("q6", "few", false), a("q7", "few", false)];
  const s = P.aggregateAttempts(rows);
  assert.equal(s.attempts, 8); assert.equal(s.correct, 2); assert.equal(s.assisted, 1); assert.equal(s.distinct, 7);
  assert.deepEqual(s.weak.map((w) => [w.topicId, w.n, w.right, w.pct]), [["w", 5, 2, 40]]); // "few" has only 2 questions
  assert.equal(P.aggregateAttempts([]).accuracy, 0);
});

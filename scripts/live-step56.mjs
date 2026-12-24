// Steps 5–6 live proof (server-rendered side) against the TEST seed (`node scripts/live-seed.mjs` first).
import { createClient } from "@supabase/supabase-js";
import { SEED_TOPICS, svc, ok, done, Session, URL_, ANON, PASS } from "./live-lib.mjs";

const find = async (email) => { for (let p = 1; ; p++) { const { data } = await svc.auth.admin.listUsers({ page: p, perPage: 1000 }); const u = data.users.find((x) => x.email === email); if (u) return { id: u.id, email }; if (data.users.length < 1000) return null; } };
const T = Object.fromEntries(((await svc.from("topics").select("id,title").in("id", SEED_TOPICS)).data).map((t) => [t.title.split(" ").pop(), t.id]));
const notes = (await svc.from("notes").select("id,title,plan_tag").in("topic_id", SEED_TOPICS)).data;
const mcqs = (await svc.from("mcqs").select("id,plan_tag,topic_id,public_id").like("stem", "TEST seed%")).data;
const paidMcq = mcqs.find((m) => m.plan_tag === "paid");
// The Free preview is the team's choice and moves: read it, never assume a topic.
const preview = async (table) => (await svc.from(table).select("*").eq("plan_tag", "free_preview").eq("status", "published")).data, freeMcqs = await preview("mcqs"), freeNotes = await preview("notes"), freeMcq = freeMcqs[0], open = freeNotes[0];
const words = (n) => n.extracted_text.replace(/\s+/g, " ").slice(n.title.length + 20).match(/[a-z]{4,}( [a-z]{3,}){2}/i)[0]; // three plain words from inside a note
const lockedNote = notes.find((n) => n.plan_tag === "paid"), lockedOne = notes.some((n) => n.title.includes("Topic One") && n.plan_tag === "paid");
const strip = (h) => h.replace(/<!-- -->/g, "");
const noKeys = (h) => !/keyed answer|is_correct|"isCorrect"|"correct":/.test(h);

const F = await new Session(await find("cme.seed.free@gmail.com")).signIn();
const M = await new Session(await find("cme.seed.monthly@gmail.com")).signIn();

// ---- Step 5: student core ----
let r = await F.get("/");
ok("free dashboard renders with name + Free plan", r.status === 200 && /TEST Free Student|Assalam/.test(r.text) && /Free/.test(r.text), r.status);
r = await F.get("/browse"); ok("browse lists the blocks", r.status === 200 && /Block A/.test(r.text) && /Block B/.test(r.text) && /Block C/.test(r.text));
r = await F.get(`/topic/${T.One}`);
ok("topic hub (free): every note is named, the paid ones are locked", r.status === 200 && /TEST Master Notes — Topic One/.test(r.text) && /TEST Revision Notes/.test(r.text) && (!lockedOne || /lock/i.test(r.text)), r.status);
r = await F.get(`/topic/${open.topic_id}`); ok("topic hub (free): the preview notes open", r.status === 200 && freeNotes.filter((n) => n.topic_id === open.topic_id).every((n) => r.text.includes(`/read/note/${n.id}`)), r.status);
ok("topic hub never ships note text or R2 keys", !/TEST placeholder text|notes\/[0-9a-f-]{36}\.pdf|r2_key/.test(r.text));
r = await F.get(`/topic/${T.Three}`); ok("topic hub (free): non-preview topic shows locks", r.status === 200 && /lock/i.test(r.text));
r = await M.get(`/topic/${T.Three}`); ok("topic hub (monthly): renders", r.status === 200 && /TEST Master Notes — Topic Three/.test(r.text));
r = await F.get("/notes"); ok("Notes shows the two kinds and nothing else", r.status === 200 && /Master Notes/.test(r.text) && /Revision Notes/.test(r.text) && !/lecture notes|textbook/i.test(r.text));
r = await F.get("/search?q=TEST"); ok("search (free): titles shown, no text from a locked note", r.status === 200 && /TEST Topic/.test(r.text) && !/Topic Three TEST placeholder/.test(r.text), r.status);
r = await F.get(`/search?q=${encodeURIComponent(words(open))}`); ok("search (free): the text of a preview note is found", r.status === 200 && r.text.includes(open.title), words(open));
r = await F.get("/search?q=placeholder"); ok("search (free) cannot find locked text", r.status === 200 && !/TEST Master Notes — Topic Three/.test(r.text));
r = await F.get("/plans"); ok("plans page shows Rs 500 + Rs 1,500", /500/.test(r.text) && /1,500/.test(r.text));
r = await F.get("/contact"); ok("contact page renders (number placeholder)", r.status === 200);
r = await F.get("/bookmarks"); ok("bookmarks page renders", r.status === 200);
r = await M.get("/"); ok("monthly dashboard shows Monthly plan", /Monthly/.test(r.text));

// ---- Step 6: MCQ modes ----
r = await F.get(`/qbank/start?topic=${freeMcq.topic_id}&mode=tutor`);
const fsid = r.loc?.match(/session\/([0-9a-f-]{36})/)?.[1];
const fs = fsid && (await svc.from("quiz_sessions").select("question_ids").eq("id", fsid).single()).data;
ok("free QBank session holds only free-preview MCQs", fs && fs.question_ids.length > 0 && fs.question_ids.every((id) => freeMcqs.some((m) => m.id === id)), fs?.question_ids.length);
r = await F.get(`/session/${fsid}`);
ok("session page renders with MCQ ID visible", r.status === 200 && /CME-\d{4}/.test(r.text), r.status);
ok("session page payload carries NO answer keys / explanations before answering", noKeys(r.text));
r = await F.get(`/qbank/start?mcq=${paidMcq.id}&mode=tutor`);
ok("free cannot start a paid MCQ by direct link", /qbank\?empty=1/.test(r.loc ?? ""), r.loc);
r = await M.get(`/session/${fsid}`); ok("another student cannot open someone else's session", r.status === 404 || (r.status >= 300 && r.status < 400), r.status);
r = await F.get("/quiz-builder"); ok("free: Quiz Builder is open to use, nothing disabled, no lock message before the last button", r.status === 200 && !/<fieldset disabled=""/.test(r.text) && /name="mode"/.test(r.text) && /name="topic"/.test(r.text) && !/part of the paid plans\.<\/p>/.test(r.text));
{ const had = async () => (await svc.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("student_id", F.user.id)).count, n0 = await had();
  r = await F.submit("/quiz-builder", "Create quiz", { topic: [T.One, T.Three], count: "5", mode: "tutor", pool: "mix", random: "on", images: "on" });
  ok("free presses Create quiz: the server refuses, the plan message with the way to Plans appears, no quiz is made", r.status === 200 && !r.loc && /Quiz Builder is for paid students/.test(r.text) && (await had()) === n0, `${r.status} ${n0} ${await had()}`); }
r = await M.submit("/quiz-builder", "Create quiz", { topic: [T.One, T.Three], count: "5", mode: "tutor", pool: "mix", random: "on", images: "on" });
{ const q = (await svc.from("quiz_sessions").select("mode,area,question_ids").eq("id", r.loc?.match(/session\/([0-9a-f-]{36})/)?.[1] ?? "00000000-0000-0000-0000-000000000000").maybeSingle()).data; ok("paid: Quiz Builder starts Tutor mode with the chosen number of questions", q?.mode === "tutor" && q.area === "quiz_builder" && q.question_ids.length === 5, JSON.stringify(q)); }
r = await F.get("/mocks"); ok("free sees mocks locked (no start form)", r.status === 200 && /TEST Mock/.test(r.text) && !/Start exam/.test(r.text));

r = await M.get(`/qbank/start?topic=${T.One}&mode=tutor`);
const msid = r.loc?.match(/session\/([0-9a-f-]{36})/)?.[1];
const ms = (await svc.from("quiz_sessions").select("question_ids").eq("id", msid).single()).data;
ok("monthly QBank topic session has all 8 topic MCQs", ms.question_ids.length === 8, ms.question_ids.length);
r = await M.get(`/session/${msid}`); ok("monthly session payload has no keys", r.status === 200 && noKeys(r.text));
const blockA = (await svc.from("topics").select("subjects(modules(block_id))").eq("id", T.One).single()).data.subjects.modules.block_id, inA = (await svc.from("mcqs").select("id, topics!inner(status, subjects!inner(modules!inner(block_id)))", { count: "exact", head: true }).eq("status", "published").eq("topics.status", "active").eq("topics.subjects.modules.block_id", blockA)).count;
r = await M.get(`/qbank/start?block=${blockA}&mode=practice`);
const bs = (await svc.from("quiz_sessions").select("question_ids,mode").eq("id", r.loc?.match(/session\/([0-9a-f-]{36})/)?.[1]).single()).data;
ok("block-level practice session spans subjects (every published MCQ of Block A)", bs?.mode === "practice" && inA >= 15 && bs.question_ids.length === Math.min(100, inA), bs?.question_ids.length);
r = await M.get("/quiz-builder"); ok("monthly sees Quiz Builder form", r.status === 200 && /name="mode"/.test(r.text));
r = await M.get("/mocks"); ok("monthly can start the TEST mock", /Start exam|Resume exam/.test(r.text));

// ---- direct API with the student's own JWT (bypassing the website) ----
const sb = createClient(URL_, ANON, { auth: { persistSession: false } });
await sb.auth.signInWithPassword({ email: "cme.seed.free@gmail.com", password: PASS });
let q = await sb.from("mcq_options").select("is_correct").limit(1);
ok("API: student cannot read is_correct", !!q.error, q.error?.message);
q = await sb.from("mcq_options").select("explanation").limit(1); ok("API: student cannot read explanations", !!q.error, q.error?.message);
q = await sb.from("mcqs").select("id").eq("id", paidMcq.id); ok("API: free cannot read a paid MCQ", !q.error && q.data.length === 0);
q = await sb.from("mcqs").select("id").eq("id", freeMcq.id); ok("API: free can read a preview MCQ", q.data?.length === 1);
q = await sb.from("notes").select("r2_key").limit(1); ok("API: student cannot read note r2_key", !!q.error, q.error?.message);
q = await sb.from("notes").select("id").eq("id", lockedNote.id); ok("API: free cannot see a locked note row", (q.data ?? []).length === 0);
q = await sb.from("quiz_sessions").insert({ student_id: (await find("cme.seed.free@gmail.com")).id, area: "qbank", mode: "tutor", question_ids: [paidMcq.id] });
ok("API: student cannot write sessions directly", !!q.error, q.error?.message);
q = await sb.from("attempts").insert({ mcq_id: paidMcq.id, is_correct: true }); ok("API: student cannot write attempts directly", !!q.error);
done();

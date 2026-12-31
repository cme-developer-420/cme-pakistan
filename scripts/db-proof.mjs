// Step 2 proof: applies supabase/migrations to a throwaway Postgres (PGlite + pgvector) with a
// minimal Supabase shim (auth schema, anon/authenticated/service_role roles) and runs the RLS /
// publish-rule checks. Test rows are labelled TEST and live only in the in-memory database.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

const db = new PGlite();
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  cond ? pass++ : fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
};

await db.exec(`
  create schema auth;
  -- pgvector is not bundled with this local engine: stand-in type so the schema loads.
  -- (create extension vector is stripped below; verify it on Supabase.)
  create domain public.vector as real[];
  create function public.vector_dims(v public.vector) returns int language sql immutable as 'select array_length(v, 1)';
  create function public.vec_cos_stub(a public.vector, b public.vector) returns float8 language sql immutable as 'select 0::float8';
  create operator public.<=> (leftarg = public.vector, rightarg = public.vector, function = public.vec_cos_stub);
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb, email text, encrypted_password text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select jsonb_build_object('aal', nullif(current_setting('request.jwt.claim.aal', true), '')) $$;
  create role anon nologin; create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to service_role;
  alter default privileges in schema public grant all on sequences to service_role;
  alter default privileges in schema public grant all on functions to service_role;
`);

for (const f of readdirSync("supabase/migrations").sort()) {
  // Local stand-in for pgvector: no sized vectors and no HNSW here (both verified on Supabase itself).
  const sql = readFileSync(`supabase/migrations/${f}`, "utf8").replace("create extension if not exists vector;", "")
    .replace(/vector\(1536\)/g, "vector").replace(/create index if not exists \w+ on [\w.]+ using hnsw \([^)]*\);/g, "");
  if (f.startsWith("0021")) await db.exec(`insert into topics (subject_id, title) select id, 'TEST before 0021' from subjects limit 1;
    insert into notes (topic_id, kind, title) select id, k, 'TEST old ' || k from topics, unnest(array['lecture','revision']) k;
    insert into textbook_chapters (title) values ('TEST old chapter'); insert into chapter_topics select c.id, t.id, 2, 3 from textbook_chapters c, topics t`); // a database that is already in use
  try { await db.exec(sql); ok(`migration ${f} applies`, true); }
  catch (e) { ok(`migration ${f} applies`, false, e.message); process.exit(1); }
}
{
  const kinds = (await db.query(`select title, kind from notes order by title`)).rows.map((x) => `${x.title}=${x.kind}`).join();
  ok("0021 keeps every note: lecture becomes master, revision stays", kinds === "TEST old lecture=master,TEST old revision=revision", kinds);
  ok("0021 keeps the textbook chapter and its page range", (await db.query(`select page_from, page_to from chapter_topics`)).rows[0]?.page_to === 3);
  await db.exec(`delete from chapter_topics; delete from textbook_chapters; delete from notes; delete from topics`);
}
await db.exec(`grant all on all tables in schema public to service_role;
  grant all on all sequences in schema public to service_role;
  grant execute on all functions in schema public to service_role;`);

async function as(uid, role, sql, params, aal = "aal1") {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false), set_config('request.jwt.claim.aal', '${aal}', false); set role ${role};`);
  try { const r = await db.query(sql, params); return { rows: r.rows }; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`); }
}
const su = async (sql, params) => (await db.query(sql, params)).rows;
const suTry = async (sql, params) => { try { await db.query(sql, params); return {}; } catch (e) { return { error: e.message }; } };

// ---- structure ----
const tables = await su(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r'`);
ok(`RLS enabled on every public table (${tables.length} tables)`, tables.every((t) => t.relrowsecurity),
  tables.filter((t) => !t.relrowsecurity).map((t) => t.relname).join(","));
const c = async (t) => Number((await su(`select count(*)::int n from ${t}`))[0].n);
ok("seed: 1 year, 3 blocks, 5 modules, 30 subjects (6 per module), 0 topics",
  (await c("years")) === 1 && (await c("blocks")) === 3 && (await c("modules")) === 5 &&
  (await c("subjects")) === 30 && (await c("topics")) === 0);
const minors = await su(`select count(*)::int n from subjects where title='Minors'`);
ok("Minors present in every module", minors[0].n === 5);
const struct = await su(`select b.title blk, string_agg(m.title, ',' order by m.position) mods
  from blocks b join modules m on m.block_id=b.id group by b.title order by b.title`);
ok("Block A=Foundation,Blood; B=MSK; C=CVS,Respiratory",
  JSON.stringify(struct.map((r) => [r.blk, r.mods])) ===
  JSON.stringify([["Block A","Foundation,Blood"],["Block B","MSK"],["Block C","CVS,Respiratory"]]));

// ---- users ----
const U = { author: "a0000000-0000-0000-0000-000000000001", reviewer: "a0000000-0000-0000-0000-000000000002",
  free: "a0000000-0000-0000-0000-000000000003", paid: "a0000000-0000-0000-0000-000000000004",
  expired: "a0000000-0000-0000-0000-000000000005" };
for (const [k, id] of Object.entries(U)) {
  await su(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [id, JSON.stringify({ name: `TEST ${k}`, whatsapp: "03001234567",
    college: "Test College", university: "Test Univ", year: "1st", role: "superadmin" })]);
}
const p = await su(`select * from profiles where id=$1`, [U.free]);
ok("signup trigger stores name, whatsapp, college, university, year",
  p[0].display_name === "TEST free" && p[0].whatsapp === "03001234567" && p[0].college === "Test College" &&
  p[0].university === "Test Univ" && p[0].year === "1st");
ok("metadata cannot grant a role (role stays student)", p[0].role === "student");
await su(`update profiles set role='author' where id=$1`, [U.author]);
await su(`update profiles set role='reviewer' where id=$1`, [U.reviewer]);
await su(`insert into subscriptions (student_id, plan, ends_at) values ($1,'monthly', now()+interval '30 days')`, [U.paid]);
await su(`insert into subscriptions (student_id, plan, starts_at, ends_at) values ($1,'yearly', now()-interval '40 days', now()-interval '1 day')`, [U.expired]);
ok("plan derived: paid=monthly, free=free, expired=free",
  (await su(`select current_plan($1) p`, [U.paid]))[0].p === "monthly" &&
  (await su(`select current_plan($1) p`, [U.free]))[0].p === "free" &&
  (await su(`select current_plan($1) p`, [U.expired]))[0].p === "free");

// ---- anon reads nothing private ----
let anonReadable = [];
for (const t of tables) {
  const r = await as(null, "anon", `select count(*) from public.${t.relname}`);
  if (!r.error) anonReadable.push(t.relname);
}
ok("anon cannot read ANY table", anonReadable.length === 0, anonReadable.join(","));

// ---- content via the admin path (TEST content) ----
const topic = (await su(`insert into topics (subject_id, title) select id, 'TEST topic' from subjects limit 1 returning id`))[0].id;
async function mkMcq(i, status = "draft") {
  const m = (await su(`insert into mcqs (topic_id, stem, author_id, status) values ($1,$2,$3,'draft') returning id`,
    [topic, `TEST question ${i}`, U.author]))[0].id;
  for (const [j, l] of ["A", "B", "C", "D"].entries())
    await su(`insert into mcq_options (mcq_id,label,text,is_correct,explanation,position) values ($1,$2,$3,$4,$5,$6)`,
      [m, l, `TEST option ${l}`, j === 0, `TEST why ${l}`, j]);
  return m;
}
const m0 = await mkMcq(0);
let r = await suTry(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [m0, U.reviewer]);
ok("cannot jump draft -> published", !!r.error, r.error);
await su(`update mcqs set status='waiting_for_checking' where id=$1`, [m0]);
r = await suTry(`update mcqs set status='published', reviewer_id=author_id where id=$1`, [m0]);
ok("author cannot publish own MCQ (service-role path too)", !!r.error && /own/.test(r.error), r.error);
r = await suTry(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [m0, U.free]);
ok("non-reviewer role cannot publish", !!r.error, r.error);
await as(U.author, "authenticated", `update mcqs set status='published' where id='${m0}'`);
r = await as(U.author, "authenticated", `update public.mcqs set status='published', reviewer_id='${U.reviewer}' where id='${m0}'`);
ok("author via API cannot update content at all (no grant)", !!r.error, r.error);
r = await suTry(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [m0, U.reviewer]);
ok("reviewer publishes -> ok", !r.error, r.error);
const pub = (await su(`select public_id, status from mcqs where id=$1`, [m0]))[0];
ok("public ID assigned on first publish (CME-1001 format)", /^CME-1001$/.test(pub.public_id), pub.public_id);
r = await suTry(`update mcqs set public_id='CME-9999' where id=$1`, [m0]);
ok("public ID cannot change", !!r.error, r.error);
const mx = await mkMcq("x");
await su(`update mcqs set status='waiting_for_checking' where id=$1`, [mx]);
await su(`delete from mcq_options where mcq_id=$1 and label='D'`, [mx]);
r = await suTry(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [mx, U.reviewer]);
ok("publish blocked when options incomplete", !!r.error, r.error);
const mc = await mkMcq("noexp");
await su(`update mcq_options set explanation='' where mcq_id=$1 and label='B'`, [mc]);
await su(`update mcqs set status='waiting_for_checking' where id=$1`, [mc]);
r = await suTry(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [mc, U.reviewer]);
ok("publish blocked when an option has no explanation", !!r.error, r.error);
r = await suTry(`insert into mcqs (topic_id, stem, status) values ($1,'x','published')`, [topic]);
ok("cannot create content already published", !!r.error, r.error);

const ids = [m0];
for (let i = 1; i < 12; i++) {
  const id = await mkMcq(i); ids.push(id);
  await su(`update mcqs set status='waiting_for_checking' where id=$1`, [id]);
  await su(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [id, U.reviewer]);
}
const noteIds = [];
for (let i = 0; i < 3; i++) {
  const n = (await su(`insert into notes (topic_id, kind, title, r2_key, text_status, extracted_text, author_id)
    values ($1,'master',$2,'test/key.pdf','ready','TEST SECRET TEXT',$3) returning id`, [topic, `TEST note ${i}`, U.author]))[0].id;
  await su(`update notes set status='waiting_for_checking' where id=$1`, [n]);
  await su(`update notes set status='published', reviewer_id=$2 where id=$1`, [n, U.reviewer]);
  noteIds.push(n);
}
r = await suTry(`select set_free_preview($1::uuid[], $2::uuid[])`, [ids.slice(0, 9), noteIds.slice(0, 2)]);
ok("free preview must be exactly 10 MCQs + 2 notes", !!r.error, r.error);
r = await suTry(`select set_free_preview($1::uuid[], $2::uuid[])`, [ids.slice(0, 10), noteIds.slice(0, 2)]);
ok("free preview set (10 + 2)", !r.error, r.error);

// ---- RLS for students ----
const freeMcq = await as(U.free, "authenticated", `select id from public.mcqs`);
ok("free student reads ONLY the 10 preview MCQs (of 12 published)", freeMcq.rows?.length === 10, `${freeMcq.rows?.length}`);
const paidMcq = await as(U.paid, "authenticated", `select id from public.mcqs`);
ok("paid student reads all 12 published MCQs", paidMcq.rows?.length === 12, `${paidMcq.rows?.length}`);
const expMcq = await as(U.expired, "authenticated", `select id from public.mcqs`);
ok("expired paid account is back to preview only (10)", expMcq.rows?.length === 10);
const freeNotes = await as(U.free, "authenticated", `select id from public.notes`);
ok("free student sees only the 2 preview notes", freeNotes.rows?.length === 2);
const paidNotes = await as(U.paid, "authenticated", `select id from public.notes`);
ok("paid student sees all 3 published notes", paidNotes.rows?.length === 3);
r = await as(U.paid, "authenticated", `select is_correct from public.mcq_options`);
ok("student cannot select mcq_options.is_correct (even paid)", !!r.error, r.error);
r = await as(U.paid, "authenticated", `select explanation from public.mcq_options`);
ok("student cannot select mcq_options.explanation", !!r.error, r.error);
r = await as(U.paid, "authenticated", `select * from public.mcq_options`);
ok("select * on mcq_options is refused", !!r.error, r.error);
r = await as(U.paid, "authenticated", `select id,label,text from public.mcq_options`);
ok("options without key are readable by paid student", !r.error && r.rows.length === 48, `${r.rows?.length}`);
r = await as(U.free, "authenticated", `select id from public.mcq_options`);
ok("free student sees options only of the 10 preview MCQs", r.rows?.length === 40, `${r.rows?.length}`);
r = await as(U.paid, "authenticated", `select r2_key from public.notes`);
ok("student cannot select notes.r2_key", !!r.error, r.error);
r = await as(U.paid, "authenticated", `select extracted_text from public.notes`);
ok("student cannot select notes.extracted_text", !!r.error, r.error);
r = await as(U.paid, "authenticated", `select image_r2_key from public.mcqs`);
ok("student cannot select mcqs.image_r2_key", !!r.error, r.error);
r = await as(U.free, "authenticated", `select count(*) from public.content_chunks`);
ok("content_chunks / ai_cache unreadable by students", !!r.error);
r = await as(U.free, "authenticated", `select title, locked from public.topic_resources('${topic}')`);
ok("free student sees locked titles via topic_resources (1 locked, 2 open)",
  r.rows?.length === 3 && r.rows.filter((x) => x.locked).length === 1, JSON.stringify(r.rows));
r = await as(U.free, "authenticated", `select public.topic_mcq_count('${topic}') n`);
ok("locked MCQ count visible without content (12)", r.rows?.[0]?.n === 12);

// ---- tamper tests ----
r = await as(U.free, "authenticated", `update public.profiles set role='superadmin' where id='${U.free}'`);
ok("student cannot change own role", !!r.error, r.error);
r = await as(U.free, "authenticated", `update public.profiles set account_status='active' where id='${U.free}'`);
ok("student cannot change account_status", !!r.error, r.error);
r = await as(U.free, "authenticated", `insert into public.subscriptions (student_id, plan, ends_at) values ('${U.free}','yearly', now()+interval '1 year')`);
ok("student cannot insert a subscription (plan tamper)", !!r.error, r.error);
r = await as(U.free, "authenticated", `update public.subscriptions set ends_at = now()+interval '9 years' where student_id='${U.paid}'`);
ok("student cannot extend a subscription", !!r.error, r.error);
r = await as(U.free, "authenticated", `insert into public.attempts (student_id, mcq_id, topic_id, is_correct, mode, area) values ('${U.free}','${ids[0]}','${topic}', true,'tutor','qbank')`);
ok("student cannot write attempts (server grades)", !!r.error, r.error);
r = await as(U.free, "authenticated", `insert into public.payments (student_id, plan, amount_pkr, method, transaction_id, status) values ('${U.free}','yearly',1500,'bank','TXN-FAKE','verified')`);
ok("student cannot write payments", !!r.error, r.error);
r = await as(U.free, "authenticated", `select id from public.audit_log`);
ok("student cannot read audit_log", !!r.error || r.rows.length === 0, r.error);
r = await as(U.free, "authenticated", `select id from public.profiles`);
ok("student sees only own profile", r.rows?.length === 1 && r.rows[0].id === U.free);
r = await as(U.free, "authenticated", `update public.site_settings set value='x' where key='contact_number'`);
ok("student cannot edit site settings", !!r.error, r.error);
r = await as(U.free, "authenticated", `update public.free_preview set position=99`);
ok("student cannot edit free preview", !!r.error, r.error);
r = await as(U.free, "authenticated", `select public.current_plan('${U.paid}')`);
ok("student cannot probe another user's plan", !!r.error, r.error);

// ---- devices ----
await su(`insert into devices (student_id, device_class, fingerprint_hash) values ($1,'laptop','fp-l1')`, [U.paid]);
r = await suTry(`insert into devices (student_id, device_class, fingerprint_hash) values ($1,'laptop','fp-l2')`, [U.paid]);
ok("second laptop refused at DB level", !!r.error, r.error);
r = await suTry(`insert into devices (student_id, device_class, fingerprint_hash) values ($1,'mobile','fp-m1')`, [U.paid]);
ok("one laptop + one mobile allowed", !r.error, r.error);
await su(`update devices set revoked_at=now() where student_id=$1 and device_class='laptop'`, [U.paid]);
r = await suTry(`insert into devices (student_id, device_class, fingerprint_hash) values ($1,'laptop','fp-l2')`, [U.paid]);
ok("after sign-out-old-device a new laptop is allowed", !r.error, r.error);

// ---- payments / audit / removal ----
await su(`insert into payments (student_id, plan, amount_pkr, method, transaction_id) values ($1,'monthly',500,'bank','TXN-0001')`, [U.free]);
r = await suTry(`insert into payments (student_id, plan, amount_pkr, method, transaction_id) values ($1,'yearly',1500,'easypaisa',' txn-0001 ')`, [U.paid]);
ok("duplicate transaction ID (case/space-insensitive) rejected", !!r.error, r.error);
r = await suTry(`update payments set status='rejected' where transaction_id='TXN-0001'`);
ok("rejection requires a reason", !!r.error, r.error);
const aud = await su(`select action, count(*)::int n from audit_log group by action order by action`);
ok("audit log recorded publishes", aud.find((a) => a.action === "content.published")?.n >= 12, JSON.stringify(aud));
r = await suTry(`update audit_log set action='x'`);
ok("audit_log is append-only (update refused)", !!r.error, r.error);
r = await suTry(`delete from audit_log`);
ok("audit_log is append-only (delete refused)", !!r.error, r.error);
await su(`update notes set status='removed' where id=$1`, [noteIds[2]]);
const rm = (await su(`select removed_at, purge_after from notes where id=$1`, [noteIds[2]]))[0];
ok("removing sets removed_at + purge_after (hide first, purge later)", rm.removed_at && rm.purge_after > rm.removed_at);
r = await as(U.paid, "authenticated", `select id from public.notes`);
ok("removed note disappears for students at once", r.rows?.length === 2);
await su(`update notes set status='published' where id=$1`, [noteIds[2]]);
ok("removed note can be restored in grace", (await su(`select purge_after from notes where id=$1`, [noteIds[2]]))[0].purge_after === null);
await su(`update profiles set account_status='suspended' where id=$1`, [U.paid]);
ok("suspended paid account drops to free access", (await su(`select current_plan($1) p`, [U.paid]))[0].p === "free");

// ---- AI accounting + counters (service role only) ----
for (const fn of ["ai_take(uuid,text,int)", "ai_refund(uuid,text)", "ai_retrieve(text,vector,uuid,int)", "bump_topic_attempts(uuid,uuid,int,int,int)"]) {
  r = await as(U.paid, "authenticated", `select has_function_privilege('authenticated', 'public.${fn}', 'execute') x`);
  ok(`students cannot execute ${fn.split("(")[0]}`, r.rows?.[0]?.x === false, JSON.stringify(r.rows ?? r.error));
}
let takes = [];
for (let i = 0; i < 4; i++) takes.push((await su(`select * from ai_take($1,'chat',3)`, [U.free]))[0]);
ok("monthly AI cap is hard (3 allowed, 4th refused)", takes.map((t) => t.allowed).join() === "true,true,true,false", JSON.stringify(takes));
await su(`select ai_refund($1,'chat')`, [U.free]);
ok("refund gives one back", (await su(`select * from ai_take($1,'highlight',3)`, [U.free]))[0].allowed === true);
r = await as(U.paid, "authenticated", `select count(*)::int n from ai_usage`);
ok("students see only their own AI usage", r.rows?.[0]?.n === 0, JSON.stringify(r.rows ?? r.error));
const quiz = [await mkMcq("count 1"), await mkMcq("count 2"), await mkMcq("count 3")];
const tpNow = async () => (await su(`select mcqs_attempted, attempts_total, attempts_correct from topic_progress where student_id=$1 and topic_id=$2`, [U.free, topic]))[0] ?? { mcqs_attempted: 0, attempts_total: 0, attempts_correct: 0 };
const before = await tpNow(), answer = (rows) => su(`insert into attempts (student_id, mcq_id, topic_id, is_correct, seconds, mode, area, created_at) select $1, x.m, $2, x.c, 10, 'tutor', 'qbank', x.t from jsonb_to_recordset($3) as x(m uuid, c boolean, t timestamptz)`, [U.free, topic, JSON.stringify(rows)]);
await answer([{ m: quiz[0], c: true, t: "2026-12-01T10:00:00Z" }, { m: quiz[0], c: false, t: "2026-12-01T10:01:00Z" }, { m: quiz[1], c: false, t: "2026-12-01T20:00:00Z" }]);
await answer([{ m: quiz[1], c: true, t: "2026-12-02T10:00:00Z" }]); await answer([{ m: quiz[2], c: false, t: "2026-12-02T10:00:00Z" }]);
await su(`select bump_topic_attempts($1,$2,9,9,9)`, [U.free, topic]); // what the older website still calls: counts nothing
const tpc = await tpNow();
ok("answers count themselves: 3 different questions, 5 answers, 2 right", tpc.mcqs_attempted - before.mcqs_attempted === 3 && tpc.attempts_total - before.attempts_total === 5 && tpc.attempts_correct - before.attempts_correct === 2, JSON.stringify(tpc));
const ad = await su(`select day::text, answered, correct, seconds from answer_days where student_id=$1 and day in ('2026-12-01','2026-12-02') order by day`, [U.free]);
ok("answers per Pakistan day: 1 am on 2 December counts on 2 December", JSON.stringify(ad) === JSON.stringify([{ day: "2026-12-01", answered: 2, correct: 1, seconds: 20 }, { day: "2026-12-02", answered: 3, correct: 1, seconds: 30 }]), JSON.stringify(ad));
ok("the days, the topic counters and the answers themselves always add up to the same", (await su(`select (select count(*) from attempts)::int a, (select coalesce(sum(answered),0) from answer_days)::int b, (select coalesce(sum(attempts_total),0) from topic_progress)::int c, (select count(*) from attempts where is_correct)::int d, (select coalesce(sum(correct),0) from answer_days)::int e, (select coalesce(sum(attempts_correct),0) from topic_progress)::int f`)).every((x) => x.a === x.b && x.b === x.c && x.d === x.e && x.e === x.f));
ok("a student reads only their own answer days and cannot write them", (await as(U.free, "authenticated", "select day from answer_days")).rows.length >= 2 && (await as(U.paid, "authenticated", "select day from answer_days")).rows.length === 0 && !!(await as(U.free, "authenticated", "update answer_days set correct = 99")).error);

// ---- payment decisions (0016) ----
const pay = (await su(`insert into payments (student_id, plan, amount_pkr, method, transaction_id, screenshot_r2_key) values ($1,'yearly',1500,'easypaisa','TXN-VERIFY-1','payments/x.webp') returning id`, [U.free]))[0].id;
r = await as(U.free, "authenticated", `select has_function_privilege('authenticated', 'public.verify_payment(uuid,uuid,int)', 'execute') x`);
ok("students cannot execute verify_payment", r.rows?.[0]?.x === false);
ok("verify activates", (await su(`select verify_payment($1,$2,30) r`, [pay, U.reviewer]))[0].r === "ok");
ok("verify twice cannot activate twice", (await su(`select verify_payment($1,$2,30) r`, [pay, U.reviewer]))[0].r === "already_verified"
  && (await su(`select count(*)::int n from subscriptions where payment_id=$1`, [pay]))[0].n === 1);
ok("verified yearly plan is current (1 year)", (await su(`select current_plan($1) p`, [U.free]))[0].p === "yearly"
  && (await su(`select (ends_at - starts_at) > interval '364 days' x from subscriptions where payment_id=$1`, [pay]))[0].x);
ok("screenshot retention set on decision; verifier recorded", (await su(`select screenshot_purge_after > now() + interval '29 days' a, verified_by = $2 b from payments where id=$1`, [pay, U.reviewer]))[0].b);
const pay2 = (await su(`insert into payments (student_id, plan, amount_pkr, method, transaction_id) values ($1,'yearly',1500,'bank','TXN-VERIFY-2') returning id`, [U.free]))[0].id;
await su(`select verify_payment($1,$2,30)`, [pay2, U.reviewer]);
ok("early renewal of the same plan stacks after the current end", (await su(`select s2.starts_at >= s1.ends_at - interval '1 second' x from subscriptions s1, subscriptions s2 where s1.payment_id=$1 and s2.payment_id=$2`, [pay, pay2]))[0].x);
const pay3 = (await su(`insert into payments (student_id, plan, amount_pkr, method, transaction_id) values ($1,'monthly',500,'bank','TXN-REJECT-1') returning id`, [U.free]))[0].id;
ok("reject needs a reason", (await su(`select reject_payment($1,$2,'',30) r`, [pay3, U.reviewer]))[0].r === "reason_required");
ok("reject with reason; cannot verify after", (await su(`select reject_payment($1,$2,'Amount not received',30) r`, [pay3, U.reviewer]))[0].r === "ok"
  && (await su(`select verify_payment($1,$2,30) r`, [pay3, U.reviewer]))[0].r === "already_rejected");
ok("payment decisions audited", (await su(`select count(*)::int n from audit_log where action in ('payment.verified','payment.rejected','plan.activated')`))[0].n >= 4);
r = await as(U.paid, "authenticated", `select screenshot_r2_key from payments`);
ok("students cannot read screenshot keys (column grant)", !!r.error, r.error);

// ---- retrieval after 0018 (keyword + meaning, visibility rules, wrong-size query vector ignored) ----
await su(`insert into content_chunks (source_type, source_id, topic_id, page_from, page_to, chunk_index, chunk_text, content_version, embedding)
  values ('note', $1, $2, 1, 1, 0, 'TEST BNP rises in heart failure', 1, array_fill(0.1::real, array[1536])::vector),
         ('note', $3, $2, 1, 1, 0, 'TEST hidden draft passage about BNP', 1, array_fill(0.1::real, array[1536])::vector)`, [noteIds[0], topic, m0]);
const ret = async (emb, t) => (await su(`select chunk_text from ai_retrieve('bnp', ${emb}, $1, 6)`, [t])).map((x) => x.chunk_text);
let got = await ret("array_fill(0.2::real, array[1536])::vector", topic);
ok("ai_retrieve (0018): topic question with a 1536-size vector returns the published passage only", got.length === 1 && got[0].includes("rises"), JSON.stringify(got));
got = await ret("array_fill(0.2::real, array[1536])::vector", null);
ok("ai_retrieve (0018): all-topics question uses the nearest-passages path, same visibility", got.length === 1 && got[0].includes("rises"), JSON.stringify(got));
got = await ret("array_fill(0.2::real, array[3])::vector", topic);
ok("ai_retrieve (0018): a query vector of another size is ignored, keyword search still answers", got.length === 1, JSON.stringify(got));
got = await ret("null", topic);
ok("ai_retrieve (0018): no embeddings configured → keyword only", got.length === 1, JSON.stringify(got));

// ---- promo codes + admin student list (0019) ----
const P = { a: "a0000000-0000-0000-0000-0000000000a1", b: "a0000000-0000-0000-0000-0000000000a2", c: "a0000000-0000-0000-0000-0000000000a3" };
for (const [k, id] of Object.entries(P)) await su(`insert into auth.users values ($1, $2, $3)`, [id, JSON.stringify({ name: `TEST promo ${k}`, whatsapp: "03001234567", college: "Test College", university: "Test Univ", year: "1st" }), `promo.${k}@test.local`]);
for (const fn of ["promo_quote(uuid,text,text,int)", "promo_redeem_free(uuid,text,text,int)", "promo_submit_payment(uuid,text,text,int,text,text,text)", "admin_students(text,text,int,int)"]) {
  r = await as(P.a, "authenticated", `select has_function_privilege('authenticated', 'public.${fn}', 'execute') x`);
  ok(`students cannot execute ${fn.split("(")[0]}`, r.rows?.[0]?.x === false, JSON.stringify(r.rows ?? r.error));
}
await su(`insert into promo_codes (code, discount_percent, applies_to, max_uses, expires_at) values
  ('TESTFREE', 100, 'yearly', 1, now() + interval '7 days'), ('TESTHALF', 40, 'both', 5, now() + interval '7 days'),
  ('TESTOLD', 50, 'both', 5, now() - interval '1 minute'), ('TESTOFF', 50, 'both', 5, now() + interval '7 days')`);
await su(`update promo_codes set disabled_at = now() where code = 'TESTOFF'`);
r = await as(P.a, "authenticated", `select count(*)::int n from promo_codes`);
ok("students cannot read promo codes", !!r.error || r.rows?.[0]?.n === 0, JSON.stringify(r.rows ?? r.error));
const free1 = (await su(`select * from promo_redeem_free($1, ' testfree ', 'yearly', 1500)`, [P.a]))[0];
ok("100% single-use code (any case/spaces) gives Yearly at once", free1.result === "ok" && (await su(`select current_plan($1) p`, [P.a]))[0].p === "yearly"
  && (await su(`select (ends_at - starts_at) > interval '364 days' x from subscriptions where id=$1`, [free1.subscription_id]))[0].x, JSON.stringify(free1));
ok("same student cannot redeem the same code twice", (await su(`select result from promo_redeem_free($1, 'TESTFREE', 'yearly', 1500)`, [P.a]))[0].result === "already_used");
ok("100% single-use code fails for a second student (used up)", (await su(`select result from promo_redeem_free($1, 'TESTFREE', 'yearly', 1500)`, [P.b]))[0].result === "used_up"
  && (await su(`select current_plan($1) p`, [P.b]))[0].p === "free");
r = await suTry(`update promo_codes set used_count = max_uses + 1 where code = 'TESTFREE'`);
ok("database refuses used_count above max_uses (limit holds even under a race)", !!r.error, r.error);
const red = (await su(`select code, discount_percent, plan, amount_pkr, status, subscription_id is not null s from promo_redemptions where student_id=$1`, [P.a]))[0];
ok("redemption recorded: student, code, discount, plan, amount 0, applied", red.code === "TESTFREE" && red.discount_percent === 100 && red.plan === "yearly" && red.amount_pkr === 0 && red.status === "applied" && red.s, JSON.stringify(red));
ok("plan-restricted code fails on the other plan", (await su(`select result from promo_quote($1, 'TESTFREE', 'monthly', 500)`, [P.c]))[0].result === "wrong_plan");
ok("expired code fails", (await su(`select result from promo_quote($1, 'TESTOLD', 'monthly', 500)`, [P.c]))[0].result === "expired"
  && (await su(`select result from promo_submit_payment($1, 'TESTOLD', 'monthly', 500, 'bank', 'TXN-PROMO-0', null)`, [P.c]))[0].result === "expired");
ok("disabled code fails", (await su(`select result from promo_quote($1, 'TESTOFF', 'yearly', 1500)`, [P.c]))[0].result === "disabled");
ok("unknown code fails", (await su(`select result from promo_quote($1, 'NOPE123', 'yearly', 1500)`, [P.c]))[0].result === "not_found");
ok("partial code is not accepted as a free activation", (await su(`select result from promo_redeem_free($1, 'TESTHALF', 'yearly', 1500)`, [P.c]))[0].result === "not_free");
const q40 = (await su(`select * from promo_quote($1, 'TESTHALF', 'yearly', 1500)`, [P.c]))[0];
ok("40% quote: Rs 1500 → Rs 900", q40.result === "ok" && q40.amount_pkr === 900, JSON.stringify(q40));
const sp1 = (await su(`select * from promo_submit_payment($1, 'TESTHALF', 'yearly', 1500, 'easypaisa', 'TXN-PROMO-1', 'payments/p.webp')`, [P.c]))[0];
ok("partial code: payment saved with the reduced amount, plan NOT active yet", sp1.result === "ok" && (await su(`select amount_pkr from payments where id=$1`, [sp1.payment_id]))[0].amount_pkr === 900
  && (await su(`select current_plan($1) p`, [P.c]))[0].p === "free", JSON.stringify(sp1));
ok("duplicate transaction ID with a code rolls back (no use taken)", (await su(`select result from promo_submit_payment($1, 'TESTHALF', 'yearly', 1500, 'bank', 'txn-promo-1', null)`, [P.b]))[0].result === "duplicate_txn"
  && (await su(`select used_count from promo_codes where code='TESTHALF'`))[0].used_count === 1);
await su(`select reject_payment($1,$2,'Amount not received',30)`, [sp1.payment_id, U.reviewer]);
ok("rejected payment releases the use (count back, redemption released)", (await su(`select used_count from promo_codes where code='TESTHALF'`))[0].used_count === 0
  && (await su(`select status from promo_redemptions where payment_id=$1`, [sp1.payment_id]))[0].status === "released");
const sp2 = (await su(`select * from promo_submit_payment($1, 'TESTHALF', 'yearly', 1500, 'easypaisa', 'TXN-PROMO-2', null)`, [P.c]))[0];
await su(`select verify_payment($1,$2,30)`, [sp2.payment_id, U.reviewer]);
ok("after a release the student can use it again; verify → applied + linked subscription, plan active", sp2.result === "ok"
  && (await su(`select status = 'applied' and subscription_id is not null x from promo_redemptions where payment_id=$1`, [sp2.payment_id]))[0].x
  && (await su(`select current_plan($1) p`, [P.c]))[0].p === "yearly");
r = await as(P.c, "authenticated", `select code, amount_pkr from promo_redemptions`);
ok("students read only their own redemptions (payment history)", r.rows?.length === 2 && r.rows.every((x) => x.code === "TESTHALF"), JSON.stringify(r.rows ?? r.error));
r = await as(P.b, "authenticated", `select count(*)::int n from promo_redemptions`);
ok("another student sees none of them", r.rows?.[0]?.n === 0, JSON.stringify(r.rows ?? r.error));
const yearly = await su(`select display_name, email, plan, plan_starts_at, plan_ends_at, total from admin_students('yearly', null, 100, 0)`);
ok("admin_students('yearly') lists only Yearly students with email + start/end", yearly.length >= 2 && yearly.every((x) => x.plan === "yearly" && x.plan_starts_at && x.plan_ends_at > x.plan_starts_at)
  && ["promo.a@test.local", "promo.c@test.local"].every((e) => yearly.some((x) => x.email === e)) && !yearly.some((x) => x.email === "promo.b@test.local") && Number(yearly[0].total) === yearly.length, JSON.stringify(yearly.map((x) => x.email)));
const freeL = await su(`select plan, plan_ends_at from admin_students('free', null, 100, 0)`);
ok("admin_students('free') lists Free students with no plan dates", freeL.length >= 1 && freeL.every((x) => x.plan === "free" && !x.plan_ends_at), JSON.stringify(freeL));
ok("admin_students search matches email", (await su(`select email from admin_students(null, 'promo.b@', 10, 0)`)).map((x) => x.email).join() === "promo.b@test.local");

// ---- rate limits (0017) ----
const hits = [];
for (let i = 0; i < 4; i++) hits.push((await su(`select rate_hit('login:x@y.z', 900, 3) a`))[0].a);
ok("rate_hit allows up to the limit then refuses", hits.join() === "true,true,true,false", hits.join());
ok("rate_hit keys are independent", (await su(`select rate_hit('login:other@y.z', 900, 3) a`))[0].a === true);
r = await as(U.free, "authenticated", `select has_function_privilege('authenticated', 'public.rate_hit(text,int,int)', 'execute') x`);
ok("students cannot execute rate_hit", r.rows?.[0]?.x === false);
r = await as(U.free, "authenticated", `select count(*)::int n from rate_hits`);
ok("students cannot read rate_hits", !!r.error || r.rows?.[0]?.n === 0, JSON.stringify(r.rows ?? r.error));

// ---- 0020: flashcards, own notes, planner ----
{
  const note = (await su(`insert into notes (topic_id, kind, title, r2_key, text_status, extracted_text, author_id) values ($1,'master','TEST card source','k','ready','t',$2) returning id`, [topic, U.author]))[0].id;
  const add = (cols, vals) => suTry(`insert into flashcards (topic_id, kind, front, back, author_id${cols}) values ($1,'qa','TEST front','TEST back',$2${vals})`, [topic, U.author]);
  ok("0023: a card needs only its topic", !(await add("", "")).error);
  ok("card with two sources is refused", !!(await add(", note_id, mcq_id", `,'${note}','${m0}'`)).error);
  ok("card cannot be created published", !!(await add(", note_id, status", `,'${note}','published'`)).error);
  const card = (await su(`insert into flashcards (topic_id, kind, front, back, author_id, note_id) values ($1,'qa','TEST front','TEST back',$2,$3) returning id`, [topic, U.author, note]))[0].id;
  await su(`update flashcards set status='waiting_for_checking' where id=$1`, [card]);
  ok("author cannot publish own card", /own/.test((await suTry(`update flashcards set status='published', reviewer_id=author_id where id=$1`, [card])).error ?? ""));
  ok("a different reviewer publishes the card", !(await suTry(`update flashcards set status='published', reviewer_id=$2 where id=$1`, [card, U.reviewer])).error);
  ok("image card needs its picture before checking", !!(await suTry(`insert into flashcards (topic_id, kind, front, back, author_id, note_id, status) values ($1,'image','f','b',$2,$3,'waiting_for_checking')`, [topic, U.author, note])).error);
  const flag = async () => (await su(`select needs_check from flashcards where id=$1`, [card]))[0].needs_check;
  await su(`update notes set title='TEST card source 2' where id=$1`, [note]); ok("renaming the source does not flag the card", !(await flag()));
  await su(`update notes set content_version = content_version + 1 where id=$1`, [note]); ok("editing the source note flags its card", await flag());
  for (const u of [U.free, U.paid]) ok(`student ${u === U.paid ? "(paid)" : "(free)"} cannot read flashcards through the API`, !!(await as(u, "authenticated", `select front from flashcards`)).error);
  const rate = async (exp, limit, who = U.paid, id = card) => (await su(`select save_card_review($1,$2,$3::timestamptz,3.1,5.2,false,now()+interval '3 days',clock_timestamp(),current_date,$4) x`, [who, id, exp, limit]))[0].x;
  ok("new card refused when the daily limit is used up", (await rate(null, 0)) === "limit");
  ok("first rating is saved", (await rate(null, 5)) === "ok"); ok("the same rating sent twice counts once", (await rate(null, 5)) === "already");
  const last = (await su(`select last_at::text t, reps from flashcard_reviews where student_id=$1`, [U.paid]))[0];
  ok("second rating needs the last one", (await rate(last.t, 0)) === "ok" && (await su(`select reps from flashcard_reviews where student_id=$1`, [U.paid]))[0].reps === 2);
  await su(`update flashcards set status='hidden' where id=$1`, [card]); ok("a hidden card takes no rating", (await rate(last.t, 5)) === "gone");
  await su(`insert into own_notes (student_id, topic_id, body) values ($1,$2,'TEST private')`, [U.expired, topic]);
  const n = async (who, t) => (await as(who, "authenticated", `select count(*)::int n from ${t}`)).rows?.[0]?.n;
  ok("own notes: the owner still reads them after the plan ended", (await n(U.expired, "own_notes")) === 1); ok("own notes: nobody else does", (await n(U.paid, "own_notes")) === 0);
  await su(`select save_study_plan($1,'TEST plan','2027-01-01','2027-01-03','mixed','{2027-01-02}',$2)`, [U.paid, JSON.stringify([{ topic_id: topic, day: "2027-01-01", position: 0 }])]);
  await su(`select save_study_plan($1,'TEST plan 2','2027-01-01','2027-01-05','single',null,$2)`, [U.paid, JSON.stringify([{ topic_id: topic, day: "2027-01-03", position: 0 }])]);
  ok("a new study plan replaces the old one", (await n(U.paid, "study_plans")) === 1 && (await n(U.paid, "study_plan_items")) === 1);
  ok("a broken plan leaves the old plan in place", !!(await suTry(`select save_study_plan($1,'x','2027-02-01','2027-01-01','mixed',null,'[]')`, [U.paid])).error && (await n(U.paid, "study_plan_items")) === 1);
  ok("another student sees no plan and no review", (await n(U.free, "study_plans")) === 0 && (await n(U.free, "study_plan_items")) === 0 && (await n(U.free, "flashcard_reviews")) === 0);
  for (const t of ["flashcard_reviews", "own_notes", "study_plans", "study_plan_items"]) ok(`student cannot write ${t} directly`, !!(await as(U.paid, "authenticated", `delete from ${t}`)).error);
  for (const f of ["flashcard_counts()", "save_card_review(uuid,uuid,timestamptz,real,real,boolean,timestamptz,timestamptz,date,int)", "save_study_plan(uuid,text,date,date,text,date[],jsonb)"]) ok(`student cannot run ${f.split("(")[0]}`, (await su(`select has_function_privilege('authenticated','public.${f}','execute') x`))[0].x === false);
}

// ---- Master and Revision notes, open topics, MFA inside the database (0021) ----
{
  const notes = async (who, sql = "select id from public.notes") => { const x = await as(who, "authenticated", sql); return x.rows ?? x.error; };
  const sub = (await su(`select subject_id s from topics where id=$1`, [topic]))[0].s, shown = noteIds.slice(0, 2);
  await su(`update profiles set account_status='active' where id=$1`, [U.paid]);
  ok("only master and revision exist as kinds", !!(await suTry(`insert into notes (topic_id, kind, title) values ($1,'lecture','x')`, [topic])).error && !!(await suTry(`insert into notes (topic_id, kind, title) values ($1,'textbook','x')`, [topic])).error);
  ok("a note always belongs to a topic", !!(await suTry(`insert into notes (topic_id, kind, title) values (null,'revision','x')`)).error);
  const t2 = (await su(`insert into topics (subject_id, title, position) values ($1,'TEST topic two',2) returning id`, [sub]))[0].id;
  const rev = (await su(`insert into notes (topic_id, kind, title, r2_key, text_status, extracted_text, author_id) values ($1,'revision','TEST revision','k','ready','TEST SECRET TEXT',$2) returning id`, [topic, U.author]))[0].id;
  await su(`update notes set status='waiting_for_checking' where id=$1`, [rev]); await su(`update notes set status='published', reviewer_id=$2 where id=$1`, [rev, U.reviewer]);
  const counts = async (t) => (await as(U.paid, "authenticated", `select masters, revisions from catalog_counts() where topic_id='${t}'`)).rows?.[0];
  const c1 = await counts(topic); ok("counts per topic: masters and revisions apart", c1?.revisions === 1 && c1?.masters >= 2, JSON.stringify(c1));
  ok("catalogue lists both kinds and no chapter", (await notes(U.paid, "select distinct kind from notes_catalog() order by kind")).map?.((x) => x.kind).join() === "master,revision");
  const finds = async (who, q = "secret") => (await notes(who, `select id, kind from search_content('${q}')`)).length;
  ok("search finds the text for a paid student", (await finds(U.paid)) >= 3);
  const freeHits = await notes(P.b, "select id from search_content('secret') where kind = 'text'");
  ok("search shows a free student text only inside the 2 preview notes", freeHits.length === 2 && freeHits.every((x) => shown.includes(x.id)), JSON.stringify(freeHits));
  const ai = async (t = null) => (await su(`select source_id, source_kind from ai_retrieve('bnp', null, $1, 6)`, [t]));
  ok("AI passages carry the kind master", (await ai())[0]?.source_kind === "master");
  await su(`update notes set topic_id=$2 where id=$1`, [noteIds[0], t2]);
  ok("a moved note is gone from AI until its passages are rebuilt, and never answers for its old topic", (await ai()).length === 0 && (await ai(topic)).length === 0);
  await su(`update content_chunks set topic_id=$2 where source_id=$1`, [noteIds[0], t2]);
  ok("after the rebuild it answers for its new topic only", (await ai(t2)).length === 1 && (await ai(topic)).length === 0);
  await su(`update topics set status='hidden' where id=$1`, [t2]);
  ok("a hidden topic takes its notes out of the API, catalogue, search and AI", !(await notes(U.paid)).some((x) => x.id === noteIds[0]) && !(await notes(U.paid, "select id from notes_catalog()")).some((x) => x.id === noteIds[0]) && !(await notes(U.paid, "select id from search_content('secret')")).some((x) => x.id === noteIds[0]) && (await ai()).length === 0);
  const mine = async (who) => (await as(who, "authenticated", "select id from mcqs where topic_id = $1", [topic], who === U.author ? "aal2" : "aal1")).rows?.length ?? 0, had = await mine(U.paid);
  await su(`update topics set status='hidden' where id=$1`, [topic]);
  const now = [await mine(U.paid), await mine(U.free), await mine(U.author)]; ok("0028: a hidden topic closes its questions to students, not to the team", had > 0 && !now[0] && !now[1] && now[2] >= had, `${had} before, then ${now}`);
  await su(`update topics set status='active' where id=$1`, [topic]);
  ok("0028: shown again, they are back", (await mine(U.paid)) === had);
  await su(`update topics set status='active' where id=$1`, [t2]); await su(`update subjects set status='hidden' where id=$1`, [sub]);
  ok("a hidden subject does the same for every topic in it", (await notes(U.paid)).length === 0 && (await finds(U.paid)) === 0 && (await ai()).length === 0);
  await su(`update subjects set status='active' where id=$1`, [sub]); await su(`update notes set status='hidden' where id=$1`, [noteIds[0]]);
  ok("a hidden note leaves the API, search and AI", !(await notes(U.paid)).some((x) => x.id === noteIds[0]) && !(await notes(U.paid, "select id from search_content('secret')")).some((x) => x.id === noteIds[0]) && (await ai()).length === 0);
  await su(`update notes set status='published' where id=$1`, [noteIds[0]]);
  ok("chapters are closed to students", !!(await as(U.paid, "authenticated", "select id from textbook_chapters")).error && !!(await as(U.paid, "authenticated", "select chapter_id from chapter_topics")).error);
  // each role reads its own part and nothing else (0022)
  const roles = {}; for (const [i, role] of ["student_review", "superadmin"].entries()) { roles[role] = `a0000000-0000-0000-0000-0000000000c${i}`; await su(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [roles[role], JSON.stringify({ name: `TEST ${role}` })]); await su(`update profiles set role=$2 where id=$1`, [roles[role], role]); }
  Object.assign(roles, { author: U.author, reviewer: U.reviewer });
  await su(`insert into topics (subject_id, title, status) values ($1,'TEST hidden topic','hidden')`, [sub]); await su(`insert into ops_log (kind, ok) values ('cleanup', true)`);
  const PART = { students: ["profiles where id <> auth.uid()", "payments", "subscriptions where student_id <> auth.uid()"], content: ["mcqs where status <> 'published'", "notes where status <> 'published'", "topics where status <> 'active'"], owner: ["audit_log", "ops_log", "site_settings where key = 'payment_screenshot_retention_days'"] };
  await su(`insert into notes (topic_id, kind, title) values ($1,'revision','TEST draft')`, [topic]);
  const SEES = { author: ["content"], reviewer: ["content"], student_review: [], superadmin: ["students", "content", "owner"] };
  for (const [role, id] of Object.entries(roles)) for (const [part, list] of Object.entries(PART)) {
    const got = []; for (const t of list) got.push(((await as(id, "authenticated", `select 1 from ${t}`, undefined, "aal2")).rows ?? []).length > 0);
    ok(`${role} asking the database directly ${SEES[role].includes(part) ? "reads" : "gets nothing of"} ${part}`, got.every((x) => x === SEES[role].includes(part)), got.join());
  }
  for (const [role, id] of Object.entries(roles)) { const rows = []; for (const t of Object.values(PART).flat()) rows.push(((await as(id, "authenticated", `select 1 from ${t}`)).rows ?? []).length); ok(`${role} with the password only, without the code, reads none of it`, rows.every((x) => x === 0), rows.join()); }
  // the remembered admin code
  const remember = () => su(`insert into devices (student_id, device_class, fingerprint_hash, code_remembered_until) values ($1,'laptop','fp-code', now() + interval '30 days') on conflict do nothing`, [roles.student_review]).then(() => su(`update devices set code_remembered_until = now() + interval '30 days' where student_id=$1`, [roles.student_review]));
  const kept = async () => (await su(`select code_remembered_until u from devices where student_id=$1`, [roles.student_review]))[0].u !== null;
  await remember(); ok("the browser can neither read nor set the remembered code", !!(await as(roles.student_review, "authenticated", "select code_remembered_until from devices", undefined, "aal2")).error && !!(await as(roles.student_review, "authenticated", "update devices set code_remembered_until = now()", undefined, "aal2")).error && await kept());
  await su(`update profiles set display_name='TEST review' where id=$1`, [roles.student_review]); ok("changing the name keeps it", await kept());
  await su(`update profiles set role='reviewer' where id=$1`, [roles.student_review]); ok("a new role forgets it", !(await kept()));
  await remember(); await su(`update auth.users set encrypted_password='x' where id=$1`, [roles.student_review]); ok("a new password forgets it", !(await kept()));
  await remember(); await su(`update profiles set account_status='suspended' where id=$1`, [roles.student_review]); ok("a suspended account forgets it", !(await kept()));
  ok("a student with a second factor is still a student", (await as(U.paid, "authenticated", "select id from profiles", undefined, "aal2")).rows.length === 1);
  const keys = (await as(U.paid, "authenticated", "select key from site_settings")).rows.map((x) => x.key);
  // ---- 0027: Operations is gone; the superadmin's preview; formatting stays with the server ----
  await su(`update profiles set role='superadmin' where id=$1`, [roles.superadmin]);
  ok("0027: nobody can be given the Operations role any more", !!(await suTry(`update profiles set role='operations' where id=$1`, [roles.student_review])).error);
  const preview = async (who, plan, sql) => { await db.exec(`select set_config('request.headers', '${plan ? `{"x-cme-preview":"${plan}"}` : ""}', false)`); try { return await as(who, "authenticated", sql, undefined, "aal2"); } finally { await db.exec(`select set_config('request.headers', '', false)`); } };
  const plan = async (who, p) => (await preview(who, p, "select my_plan() p")).rows[0].p, drafts = async (who, p) => (await preview(who, p, "select id from mcqs where status <> 'published'")).rows.length, locked = async (who, p) => (await preview(who, p, "select id from notes")).rows.length;
  ok("0027: the preview gives the superadmin the chosen plan", (await plan(roles.superadmin, "free")) === "free" && (await plan(roles.superadmin, "monthly")) === "monthly" && (await plan(roles.superadmin, "yearly")) === "yearly");
  ok("0027: in preview nothing unpublished, no people and no log", (await drafts(roles.superadmin, "")) > 0 && (await drafts(roles.superadmin, "yearly")) === 0 && (await preview(roles.superadmin, "yearly", "select id from profiles where id <> auth.uid()")).rows.length === 0 && ((await preview(roles.superadmin, "yearly", "select 1 from audit_log")).rows ?? []).length === 0);
  ok("0027: free preview sees fewer notes than monthly", (await locked(roles.superadmin, "free")) < (await locked(roles.superadmin, "monthly")));
  ok("0027: the header does nothing for anyone else", (await plan(U.free, "monthly")) === (await plan(U.free, "")) && (await locked(U.free, "monthly")) === (await locked(U.free, "")) && (await plan(U.paid, "free")) === (await plan(U.paid, "")) && (await plan(roles.student_review, "yearly")) === "free");
  ok("0027: a paid student cannot read the formatting (it holds explanations)", !!(await as(U.paid, "authenticated", "select formatted from mcqs")).error);
  ok("0027: review reports are closed to the browser", !!(await as(roles.student_review, "authenticated", "select 1 from review_reports", undefined, "aal2")).error && !!(await as(roles.superadmin, "authenticated", "select 1 from review_reports", undefined, "aal2")).error);
  ok("0027: a report that says wrong must say what", !!(await suTry(`insert into review_reports (reviewer_id, kind, item_id, is_correct) values ($1,'mcq',gen_random_uuid(),false)`, [roles.student_review])).error && !(await suTry(`insert into review_reports (reviewer_id, kind, item_id, is_correct) values ($1,'mcq',gen_random_uuid(),true)`, [roles.student_review])).error);
  const again = readFileSync("supabase/migrations/0027_formatting_review_preview.sql", "utf8"); let e27 = null; try { await db.exec(again); } catch (x) { e27 = x.message; } ok("0027 can run twice", !e27, e27);
  ok("students read only the settings their screens show", keys.includes("bank_details") && !keys.includes("flashcard_new_per_day") && !keys.some((k) => /retention|purge|mock_default|bookmark/.test(k)) && !!(await as(U.paid, "authenticated", "select updated_by from site_settings")).error, keys.join());
}

// ---- key point and explanation diagram (0023) ----
{
  const q = await mkMcq("key point"); await su(`update mcqs set status='waiting_for_checking', key_point='TEST key', explanation_image_r2_key='mcq-images/x-10x10.webp' where id=$1`, [q]);
  ok("0023: a question with key point and diagram is published by another person", !(await suTry(`update mcqs set status='published', reviewer_id=$2 where id=$1`, [q, U.reviewer])).error);
  for (const c of ["key_point", "explanation_image_r2_key"]) { const x = await as(U.paid, "authenticated", `select ${c} from public.mcqs`); ok(`a paid student cannot read ${c} from the database`, !!x.error, x.error); }
  ok("the same question without them can be read", (await as(U.paid, "authenticated", `select id, stem from public.mcqs where id='${q}'`)).rows?.length === 1);
  ok("an empty key point is refused, a long one is kept (0026)", !!(await suTry(`update mcqs set key_point=' ' where id=$1`, [q])).error && !(await suTry(`update mcqs set key_point=repeat('x', 5000) where id=$1`, [q])).error);
  await su(`update mcqs set key_point='TEST key' where id=$1`, [q]);
  ok("questions without a key point stay as they are", (await su(`select count(*)::int n from mcqs where key_point is null`))[0].n > 10);
  const again = readFileSync("supabase/migrations/0023_mcq_key_point_diagram_topic_cards.sql", "utf8"); let e = null; try { await db.exec(again); } catch (x) { e = x.message; } ok("0023 can be run twice", !e, e ?? "");
}

// ---- a superadmin may publish their own work, nobody else (0024) ----
{
  const boss = "a0000000-0000-0000-0000-000000000009", sql = readFileSync("supabase/migrations/0024_superadmin_publishes_own.sql", "utf8");
  await su(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"name":"TEST boss"}')`, [boss]); await su(`update profiles set role='superadmin' where id=$1`, [boss]);
  let e = null; try { await db.exec(sql); } catch (x) { e = x.message; } ok("0024 can be run twice", !e, e ?? "");
  const tpc = (await su(`select id from topics where title='TEST topic' limit 1`))[0].id, T = { mcq: "mcqs", note: "notes", card: "flashcards", mock: "mock_exams", edit: "content_edits" };
  const make = async (kind, who, state = "waiting_for_checking") => {
    let id;
    if (kind === "mcq") { id = await mkMcq(`own ${who}`); await su(`update mcqs set author_id=$2 where id=$1`, [id, who]); }
    if (kind === "note") id = (await su(`insert into notes (topic_id, kind, title, r2_key, text_status, extracted_text, author_id) values ($1,'master','TEST own','k','ready','t',$2) returning id`, [tpc, who]))[0].id;
    if (kind === "card") id = (await su(`insert into flashcards (topic_id, kind, front, back, author_id) values ($1,'qa','TEST own','TEST',$2) returning id`, [tpc, who]))[0].id;
    if (kind === "mock") { id = (await su(`insert into mock_exams (title, question_count, time_limit_minutes, author_id) values ('TEST own',1,10,$1) returning id`, [who]))[0].id; await su(`insert into mock_exam_questions (mock_id, mcq_id, position) values ($1,$2,1)`, [id, m0]); }
    if (kind === "edit") id = (await su(`insert into content_edits (target_kind, target_id, author_id, payload) values ('mcq',$1,$2,'{}') returning id`, [m0, who]))[0].id;
    await su(`update ${T[kind]} set status=$2 where id=$1`, [id, state]); return id;
  };
  const pub = (kind, id, who) => suTry(`update ${T[kind]} set status='published', reviewer_id=$2 where id=$1`, [id, who]);
  for (const kind of Object.keys(T)) {
    const own = await make(kind, boss), r1 = await pub(kind, own, boss); ok(`0024: superadmin publishes own ${kind}`, !r1.error, r1.error);
    for (const [name, who] of [["author", U.author], ["reviewer", U.reviewer]]) { const x = await make(kind, who), r2 = await pub(kind, x, who); ok(`${name} cannot publish own ${kind}`, /own content|different reviewer/.test(r2.error ?? ""), r2.error); }
    ok(`${kind}: a draft of their own is not published without being sent first, and never without a reviewer`, kind === "edit" ? !!(await suTry(`update content_edits set status='published', reviewer_id=null where id=$1`, [await make(kind, boss)])).error : !!(await pub(kind, await make(kind, boss, "draft"), boss)).error && !!(await suTry(`update ${T[kind]} set status='published', reviewer_id=null where id=$1`, [await make(kind, boss)])).error);
    if (kind !== "edit") { await su(`update ${T[kind]} set status='hidden' where id=$1`, [own]); ok(`own ${kind} can be hidden and shown again`, !(await suTry(`update ${T[kind]} set status='published' where id=$1`, [own])).error); }
  }
  const early = await make("note", U.author); await su(`update notes set status='hidden', reviewer_id=author_id where id=$1`, [early]); ok("hiding is no way round it: own work never published before stays refused", !!(await suTry(`update notes set status='published' where id=$1`, [early])).error);
  const shut = await make("mcq", boss); await su(`update profiles set account_status='suspended' where id=$1`, [boss]); ok("a closed superadmin account publishes nothing", !!(await pub("mcq", shut, boss)).error);
  await su(`update profiles set account_status='active', role='author' where id=$1`, [boss]); ok("a former superadmin is an author like any other", /own/.test((await pub("mcq", shut, boss)).error ?? ""));
}

// ---- 0026: no length limits on content ----
{
  await db.exec(readFileSync("supabase/migrations/0026_no_content_limits.sql", "utf8")); await db.exec(readFileSync("supabase/migrations/0026_no_content_limits.sql", "utf8")); ok("0026 can run twice", true);
  const t = (await su(`select id from topics where title='TEST topic' limit 1`))[0].id, card = (await su(`insert into flashcards (topic_id, kind, front, back, author_id) values ($1,'qa',repeat('f', 5000),repeat('b', 9000),$2) returning id`, [t, U.author]))[0].id;
  ok("0026: a long flashcard is kept, an empty side is still refused", !!card && !!(await suTry(`update flashcards set front=' ' where id=$1`, [card])).error && !!(await suTry(`update flashcards set back='' where id=$1`, [card])).error);
  ok("0026: a long key point is kept after 0023 ran again", !(await suTry(`update mcqs set key_point=repeat('x', 5000) where key_point='TEST key'`)).error);
}

// ---- 0025: where a student stopped reading ----
{
  await db.exec(readFileSync("supabase/migrations/0025_note_reading_position.sql", "utf8")); ok("0025 can run twice", true);
  const [a, b] = (await su(`select id from profiles order by created_at, id limit 2`)).map((x) => x.id), n = (await su(`select id from notes limit 1`))[0].id, put = (who, page, part) => suTry(`insert into note_positions (student_id, note_id, page, part) values ($1,$2,$3,$4) on conflict (student_id, note_id) do update set page=excluded.page, part=excluded.part`, [who, n, page, part]);
  await put(a, 2, 0.5); await put(a, 3, 0.25); await put(b, 1, 0); ok("0025: one place per student and note, the newest one", JSON.stringify(await su(`select page, part from note_positions where student_id=$1`, [a])) === '[{"page":3,"part":0.25}]');
  ok("0025: page 0 and a share over 1 are refused", !!(await put(a, 0, 0)).error && !!(await put(a, 1, 1.5)).error);
  const mine = await as(a, "authenticated", `select student_id from note_positions`); ok("0025: a student reads only their own place", mine.rows?.length === 1 && mine.rows[0].student_id === a, mine.error);
  ok("0025: a student cannot write it directly, a visitor cannot read it", !!(await as(a, "authenticated", `update note_positions set page=9`)).error && !!(await as(a, "authenticated", `insert into note_positions (student_id, note_id, page) values ('${b}','${n}',1)`)).error && !!(await as(null, "anon", `select * from note_positions`)).error);
}

// ---- load sanity (Step 10): `node scripts/db-proof.mjs --load` — 1,200 students, 100 attempts each ----
if (process.argv.includes("--load")) {
  const N = 1200, PER = 100;
  let t = Date.now();
  await su(`insert into auth.users select ('b0000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid,
    jsonb_build_object('name','TEST load '||g,'whatsapp','03001234567','college','C','university','U','year','1st') from generate_series(1,$1) g`, [N]);
  const lm = []; for (let i = 0; i < 20; i++) lm.push(await mkMcq(`load ${i}`));
  await su(`insert into attempts (student_id, mcq_id, topic_id, chosen_option_id, is_correct, seconds, mode, area, session_id, created_at)
    select p.id, m.id, $2, null, random() < 0.6, (random()*90)::smallint, 'tutor', 'qbank', gen_random_uuid(), now() - (g || ' minutes')::interval
    from (select id from profiles where display_name like 'TEST load %') p cross join generate_series(1,$1) g
    join (select id, row_number() over () rn from mcqs where id = any($3)) m on m.rn = 1 + (g % 20)`, [PER, topic, lm]);
  await db.exec(`analyze attempts; analyze profiles`);
  const rows = (await su(`select count(*)::int n from attempts`))[0].n;
  const bytes = Number((await su(`select pg_total_relation_size('attempts') b`))[0].b);
  ok(`load: ${rows} attempt rows inserted in ${Date.now() - t} ms`, rows >= N * PER);
  const per = Math.round(bytes / rows);
  console.log(`      attempts table incl. indexes: ${(bytes / 1048576).toFixed(1)} MB → ~${per} bytes/attempt`);
  console.log(`      at 1,200 students × 50 attempts/day: ~${((N * 50 * per * 30) / 1048576).toFixed(0)} MB/month`);
  const sid = (await su(`select id from profiles where display_name = 'TEST load 600'`))[0].id;
  const hot = [
    ["recent attempts for one student", `select mcq_id, is_correct from attempts where student_id=$1 order by created_at desc limit 50`, [sid]],
    ["seen/wrong pools for one student", `select mcq_id, is_correct from attempts where student_id=$1`, [sid]],
    ["attempts in one session", `select mcq_id from attempts where session_id=$1`, ["00000000-0000-0000-0000-000000000000"]],
  ];
  for (const [name, sql, params] of hot) {
    const pl = (await su(`explain ${sql}`, params)).map((x) => x["QUERY PLAN"]).join(" | ");
    t = performance.now(); await su(sql, params); const ms = (performance.now() - t).toFixed(1);
    ok(`load: ${name} uses an index (${ms} ms)`, /Index|Bitmap/.test(pl), pl.slice(0, 160));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

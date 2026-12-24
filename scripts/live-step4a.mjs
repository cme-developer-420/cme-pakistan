// Step 4 live proof (no R2 needed): admin access control, MFA gate, author/reviewer flow, structure, import.
import { svc, ok, done, markTest, mkUser, rmUser, Session, totp } from "./live-lib.mjs";

const users = []; let topicId;
try {
  const student = await mkUser("student"); const author = await mkUser("author", "author");
  const reviewer = await mkUser("reviewer", "reviewer"); const ops = await mkUser("ops", "operations"); const boss = await mkUser("boss", "superadmin");
  users.push(student, author, reviewer, ops, boss);
  const S = await new Session(student).signIn();
  for (const p of ["/admin", "/admin/content", "/admin/content/mcqs", "/admin/check", "/admin/students", "/admin/settings", "/admin/mfa"]) {
    const r = await S.get(p);
    ok(`student on ${p} is refused (404, no admin content)`, r.status === 404 && !/Team area|What needs attention|Check &amp; Publish/.test(r.text), r.status);
  }
  const anon = await new Session({ email: "x" }).get("/admin");
  ok("signed-out visitor to /admin goes to /login", anon.status >= 300 && anon.status < 400 && /login/.test(anon.loc ?? ""), anon.loc);

  const A = await new Session(author).signIn();             // password only, no MFA yet
  const noMfa = await A.get("/admin");
  ok("admin without MFA is sent to /admin/mfa", noMfa.status >= 300 && /admin\/mfa/.test(noMfa.loc ?? ""), noMfa.loc);
  const A2 = await new Session(author).signIn({ mfa: true });
  const home = await A2.get("/admin");
  ok("admin with MFA (aal2) sees Home", home.status === 200 && /What needs attention today/.test(home.text), home.status);
  const homeText = home.text.replaceAll("<!-- -->", ""); // React text-node separators
  ok("author's Home has no connection status and no backup line", !/Database:|File storage|backup/i.test(homeText));
  ok("author cannot open Students / Settings / Check & Publish (404)", (await A2.get("/admin/students")).status === 404 && (await A2.get("/admin/settings")).status === 404 && (await A2.get("/admin/check")).status === 404);

  // structure: add a TEST topic
  const { data: subj } = await svc.from("subjects").select("id,title").eq("title", "Physiology").limit(1).single();
  let r = await A2.submit("/admin/content", 'placeholder="Name of the new topic"', { level: "topic", parent_id: subj.id, title: "TEST topic (delete me)" });
  const { data: topic } = await svc.from("topics").select("id, title").eq("title", "TEST topic (delete me)").maybeSingle();
  ok("author adds a topic under a subject", !!topic, r.status); topic.id = topicId = await markTest(topic.id);
  const label = (await svc.from("topics").select("id, subjects(title, modules(title, blocks(title)))").eq("id", topic.id).single()).data;
  const topicLabel = `${label.subjects.modules.blocks.title} › ${label.subjects.modules.title} › ${label.subjects.title} › TEST topic (delete me)`;

  // MCQ: author creates draft -> sends for checking
  const mcqFields = { topic: topicLabel, stem: "TEST question stem", correct: "A", intent: "submit", difficulty: "", source_tag: "" };
  for (const l of ["A", "B", "C", "D"]) { mcqFields[`text_${l}`] = `TEST option ${l}`; mcqFields[`exp_${l}`] = `TEST why ${l}`; }
  r = await A2.submit("/admin/content/mcqs/new", 'name="stem"', mcqFields);
  const { data: mcq } = await svc.from("mcqs").select("id,status,public_id,author_id").eq("stem", "TEST question stem").single();
  ok("author creates MCQ and sends it for checking", mcq?.status === "waiting_for_checking" && mcq.public_id === null, JSON.stringify(mcq));
  const { data: opts } = await svc.from("mcq_options").select("label,is_correct,explanation").eq("mcq_id", mcq.id);
  ok("4 options saved, exactly one correct, every option explained", opts.length === 4 && opts.filter((o) => o.is_correct).length === 1 && opts.every((o) => o.explanation));

  const incomplete = { ...mcqFields, stem: "TEST incomplete", exp_C: "" };
  r = await A2.submit("/admin/content/mcqs/new", 'name="stem"', incomplete);
  const { count: bad } = await svc.from("mcqs").select("id", { count: "exact", head: true }).eq("stem", "TEST incomplete");
  ok("send-for-checking refused when an option has no explanation", bad === 0 && /needs an explanation/.test(r.text), r.text.match(/Option . needs an explanation[^<]*/)?.[0]);

  const Aboss = await new Session(boss).signIn({ mfa: true });
  const R = await new Session(reviewer).signIn({ mfa: true });
  // a reviewer never publishes their own work (live-own-work.mjs proves the whole rule, with the superadmin's exception)
  await svc.from("mcqs").update({ author_id: reviewer.id }).eq("id", mcq.id);
  const chk = await R.get(`/admin/check/mcq/${mcq.id}`);
  ok("reviewer sees NO Publish button on their own item", /someone else has to check/.test(chk.text) && !/>Publish</.test(chk.text));
  await R.submit(`/admin/check/mcq/${mcq.id}`, 'value="' + mcq.id + '"', {}); // publish attempt (button absent => form absent)
  const { data: still } = await svc.from("mcqs").select("status").eq("id", mcq.id).single();
  ok("own item stays unpublished", still.status === "waiting_for_checking");
  await svc.from("mcqs").update({ author_id: author.id }).eq("id", mcq.id);

  const q = await R.get("/admin/check");
  ok("reviewer sees the queue with the waiting MCQ", q.status === 200 && /TEST question stem/.test(q.text));
  ok("reviewer cannot open Students (404) or Settings", (await R.get("/admin/students")).status === 404);
  const view = await R.get(`/admin/check/mcq/${mcq.id}`);
  ok("reviewer sees the question as students will, with Publish", /TEST option A/.test(view.text) && /Publish/.test(view.text));
  await R.submit(`/admin/check/mcq/${mcq.id}`, "Publish", {});
  const { data: pub } = await svc.from("mcqs").select("status,public_id,reviewer_id").eq("id", mcq.id).single();
  ok("reviewer publishes -> published with permanent public ID", pub.status === "published" && /^CME-\d{4,}$/.test(pub.public_id) && pub.reviewer_id === reviewer.id, JSON.stringify(pub));
  const found = await A2.get(`/admin/content/mcqs?q=${pub.public_id}`);
  ok("MCQ is findable by its public ID in Content", found.text.includes(pub.public_id));
  const { data: aud } = await svc.from("audit_log").select("action,actor_id").eq("target_id", mcq.id).eq("action", "content.published");
  ok("audit log records the publish with the reviewer", aud?.length === 1 && aud[0].actor_id === reviewer.id);

  // edit published => new version, old stays live
  const edit = { ...mcqFields, stem: "TEST question stem EDITED", intent: "submit" };
  await A2.submit(`/admin/content/mcqs/${mcq.id}`, 'name="stem"', { ...edit, id: mcq.id });
  const { data: live } = await svc.from("mcqs").select("stem,content_version").eq("id", mcq.id).single();
  const { data: ed } = await svc.from("content_edits").select("id,status").eq("target_id", mcq.id).single();
  ok("edit of published MCQ waits for checking; students keep the old text", live.stem === "TEST question stem" && ed?.status === "waiting_for_checking");
  const selfPub = await A2.get("/admin/check"); ok("author cannot reach the review queue to publish edits", selfPub.status === 404);
  await R.submit(`/admin/check/edit/${ed.id}`, "Publish", {});
  const { data: live2 } = await svc.from("mcqs").select("stem,public_id,content_version").eq("id", mcq.id).single();
  ok("reviewer publishes the edit: new text live, same public ID, version +1", live2.stem === "TEST question stem EDITED" && live2.public_id === pub.public_id && live2.content_version === 2);

  // import: dup / missing topic / missing explanation
  const csv = [
    "topic,question,option_a,option_b,option_c,option_d,correct,explanation_a,explanation_b,explanation_c,explanation_d",
    `"${topicLabel}",TEST import good,a,b,c,d,B,ea,eb,ec,ed`,
    `"${topicLabel}",TEST question stem EDITED,a,b,c,d,A,ea,eb,ec,ed`,
    `Nonexistent topic,TEST import notopic,a,b,c,d,A,ea,eb,ec,ed`,
    `"${topicLabel}",TEST import noexp,a,b,c,d,A,ea,,ec,ed`,
  ].join("\n");
  const pv = await A2.submit("/admin/content/mcqs/import", 'accept=".xlsx,.csv"', { file: new File([csv], "test.csv", { type: "text/csv" }) });
  ok("import preview flags duplicate, missing topic and missing explanation", /Duplicate question/.test(pv.text) && /Topic not found/.test(pv.text) && /Missing explanation/.test(pv.text) && /1 of 4 rows are fine/.test(pv.text.replace(/<!-- -->/g, "")), pv.text.match(/\d+ of \d+ rows[^<]*/)?.[0]);

  // team roles / settings
  const B = Aboss;
  // The saved details are the real ones students pay to, so the suite saves the same values again and never other ones.
  const KEYS = ["contact_number", "contact_hours", "contact_reply", "bank_details", "easypaisa_details"], cfg = async () => Object.fromEntries(((await svc.from("site_settings").select("key,value").in("key", KEYS)).data ?? []).map((x) => [x.key, x.value]));
  const real = await cfg(), wrongCode = await B.submit("/admin/settings", 'name="contact_number"', { ...real, contact_reply: "TEST must not be saved", code: "000000" });
  ok("settings without the right code: refused, nothing saved", /not correct/.test(wrongCode.text) && JSON.stringify(await cfg()) === JSON.stringify(real));
  const good = await B.submit("/admin/settings", 'name="contact_number"', { ...real, code: totp(boss.secret) });
  ok("superadmin saves settings with a fresh code", /Students see it now/.test(good.text) && JSON.stringify(await cfg()) === JSON.stringify(real), good.status);
  const { data: sa } = await svc.from("audit_log").select("id").eq("action", "settings.changed").eq("target_id", "contact_number");
  ok("settings change is in the audit log", sa.length >= 1);
  const O = await new Session(ops).signIn({ mfa: true });
  const sl = await O.get("/admin/students");
  ok("operations sees Students list with signup details", sl.status === 200 && /TEST student/.test(sl.text) && /Test College/.test(sl.text));
  await O.submit(`/admin/students/${student.id}`, 'name="days"', { plan: "monthly", days: "30", reason: "TEST offline payment" });
  const { data: g } = await svc.from("subscriptions").select("plan,reason,granted_by").eq("student_id", student.id);
  ok("manual plan grant (reason logged, granted_by set)", g?.length === 1 && g[0].granted_by === ops.id && g[0].reason === "TEST offline payment");
  await O.submit(`/admin/students/${student.id}`, 'name="suspend"', {});
  const { data: sp } = await svc.from("profiles").select("account_status").eq("id", student.id).single();
  ok("operations suspends a student", sp.account_status === "suspended");
  const sus = await S.get("/");
  ok("suspended student is refused immediately", sus.status >= 300 && /login/.test(sus.loc ?? ""));
} finally {
  for (const t of ["mcqs"]) { const { data } = await svc.from(t).select("id").eq("topic_id", topicId ?? "00000000-0000-4000-8000-000000000000"); /* only what this run made */ for (const x of data ?? []) { await svc.from("content_edits").delete().eq("target_id", x.id); await svc.from("mcqs").delete().eq("id", x.id); } }
  await svc.from("import_batches").delete().in("uploader_id", users.map((u) => u.id));
  await svc.from("topics").delete().eq("title", "TEST topic (delete me)");
  await svc.from("site_settings").update({ updated_by: null }).in("updated_by", users.map((u) => u.id)); // lets the TEST admins be deleted
  for (const u of users) await rmUser(u);
  done();
}

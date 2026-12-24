// Live proof: years, blocks, modules and subjects are fixed. No control for them in the admin panel, and a forged request changes nothing.
//   node scripts/live-structure.mjs            BASE=https://... checks the live site (only once the version with the lock is deployed)
// Compares every row of the structure before and after, and puts it back should a check ever fail. One TEST topic is added and deleted.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { BASE, Session, done, mkUser, ok, openBrowser, rmUser, svc } from "./live-lib.mjs";

const OUT = join("docs", "flip-2026-12-24"), TITLE = "TEST topic structure", LEVELS = ["years", "blocks", "modules", "subjects"], users = []; mkdirSync(OUT, { recursive: true }); let b;
const all = async () => Object.fromEntries(await Promise.all(LEVELS.map(async (t) => [t, (await svc.from(t).select("*").order("id")).data])));
const before = await all(), topics = (await svc.from("topics").select("*").order("id")).data, others = async () => (await svc.from("topics").select("*").in("id", topics.map((t) => t.id)).order("id")).data, same = async () => JSON.stringify(await all()) === JSON.stringify(before);
const T = (r) => r.text.replaceAll("<!-- -->", ""), PAGE = "/admin/content", ADD = 'placeholder="Name of the new topic"';
try {
  const boss = await mkUser("boss", "superadmin"), author = await mkUser("author", "author"); users.push(boss, author);
  const [S, A] = await Promise.all([new Session(boss).signIn({ mfa: true }), new Session(author).signIn({ mfa: true })]), names = [...new Set(LEVELS.flatMap((t) => before[t].map((x) => x.title)))];
  ok("the structure is complete: 1 year, 3 blocks, 5 modules, 30 subjects", LEVELS.map((t) => before[t].length).join() === "1,3,5,30");

  // ---- no control on the page ----
  const topicIds = new Set((await svc.from("topics").select("id")).data.map((t) => t.id)), subjectIds = new Set(before.subjects.map((s) => s.id));
  for (const [who, s] of [["superadmin", S], ["author", A]]) {
    const html = T(await s.get(PAGE)), forms = [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).filter((f) => /name="(title|id|subject_id|dir)"/.test(f));
    const val = (f, n) => new RegExp(`name="${n}" value="([^"]*)"`).exec(f)?.[1], alien = forms.filter((f) => (val(f, "id") ? !topicIds.has(val(f, "id")) : !subjectIds.has(val(f, "subject_id"))));
    ok(`${who}: every form on the page belongs to a topic, one Add topic per subject`, forms.length >= 30 && !alien.length && forms.filter((f) => f.includes(ADD)).length === 30, `${forms.length} forms`);
    ok(`${who}: no name field, Add, Delete, Hide or move button for a block, module or subject`, !/Add (block|module|subject|year)|Name of the new (block|module|subject)/i.test(html) && !names.some((n) => html.includes(`value="${n}"`) || html.includes(`aria-label="Name of ${n}"`) || html.includes(`Move ${n} `) || html.includes(`Delete “${n}”`)));
  }

  // ---- forged requests: the real form, sent with other ids, as the old page did and as the new one does ----
  const target = { block: before.blocks[0], module: before.modules[0], subject: before.subjects.find((s) => !topics.some((t) => t.subject_id === s.id)) }, up = { block: before.years[0].id, module: before.blocks[0].id, subject: before.modules[0].id };
  const someTopic = [...topicIds][0], editForm = new RegExp(`name="id" value="${someTopic}"[^>]*>[\\s\\S]*name="title"`), delForm = new RegExp(`name="id" value="${someTopic}"[^>]*>(?:<!--[^>]*-->)*<button[^>]*btn-danger`);
  for (const [who, s] of [["superadmin", S], ["author", A]]) for (const level of ["block", "module", "subject"]) {
    const id = target[level].id, sent = [
      await s.submit(PAGE, ADD, { level, parent_id: up[level], subject_id: up[level], title: TITLE }), // create
      await s.submit(PAGE, editForm, { level, id, title: TITLE, status: "hidden" }), // rename and hide
      await s.submit(PAGE, delForm, { level, id })]; // delete
    ok(`${who}: a forged create, rename, hide and delete of a ${level} is refused`, sent.every((r) => r.status === 200 && /class="error"/.test(r.text)) && await same(), sent.map((r) => /class="error"[^>]*>([^<]+)/.exec(T(r))?.[1] ?? r.status).join(" | "));
  }

  // ---- topics still work, in a real browser ----
  const sub = before.subjects.find((s) => s.title === "Minors"), mine = () => svc.from("topics").select("*").eq("subject_id", sub.id).in("title", [TITLE, `${TITLE} 2`]);
  b = await openBrowser(); await b.as(S); await b.open(PAGE); await b.js("document.querySelectorAll('.nodes details').forEach((d) => { d.open = !!d.querySelector('details') || d.open; })"); await b.sleep(400); await b.shot(join(OUT, "structure.webp"), true);
  const tall = await b.js("Math.max(...[...document.querySelectorAll('button')].map((x) => x.offsetHeight))"); ok("every button on the page has its normal height", tall > 0 && tall <= 60, `${tall} px`);
  const box = `document.querySelector('input[name=subject_id][value="${sub.id}"]')`;
  await b.js(`(() => { let e = ${box}; for (let d = e; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true; e.form.dataset.t = '1'; })()`);
  await b.fill("form[data-t] input[name=title]", TITLE); await b.js("document.querySelector('form[data-t]').requestSubmit()"); await b.until(`[...document.querySelectorAll('[role=status]')].some((x) => x.innerText.includes('Added'))`);
  let row = (await mine()).data[0]; ok("superadmin adds a topic in the browser", row?.status === "active" && row.subject_id === sub.id, row?.title);
  if (row) {
    const edit = new RegExp(`name="id" value="${row.id}"[^>]*>[\\s\\S]*name="title"`);
    await S.submit(PAGE, edit, { title: `${TITLE} 2`, status: "hidden" }); row = (await mine()).data[0]; ok("superadmin renames and hides that topic", row.title === `${TITLE} 2` && row.status === "hidden");
    const links = T(await S.get(`${PAGE}?topic=${row.id}`)); ok("the topic offers notes, MCQs and flashcards", ["notes/new?topic=", "mcqs/import?topic=", "flashcards/new?topic="].every((p) => links.includes(`/admin/content/${p}${row.id}`)));
    await S.submit(PAGE, new RegExp(`name="id" value="${row.id}"[^>]*>(?:<!--[^>]*-->)*<button[^>]*btn-danger`)); ok("superadmin deletes the empty topic again", !(await mine()).data.length);
  }
  ok("blocks, modules and subjects are exactly as before", await same()); ok("all other topics are exactly as before", JSON.stringify(await others()) === JSON.stringify(topics), `${topics.length} topics`);
} catch (e) { ok("the run finished", false, e.stack); } finally {
  await b?.close(); await svc.from("topics").delete().in("title", [TITLE, `${TITLE} 2`]);
  if (!(await same())) { for (const t of LEVELS) { const ids = new Set(before[t].map((x) => x.id)); await svc.from(t).upsert(before[t]); for (const x of (await svc.from(t).select("id")).data) if (!ids.has(x.id)) await svc.from(t).delete().eq("id", x.id); } console.log("structure put back:", LEVELS.join(", ")); }
  for (const u of users) await rmUser(u);
}
console.log(BASE); done();

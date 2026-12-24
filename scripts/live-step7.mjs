// Step 7 reader proof (server side) against the TEST seed: plan check before signing, one note = that topic's own file,
// locked notes never get a URL, and the old textbook chapters are out of every student's reach.
import { PDFDocument } from "pdf-lib";
import { SEED_TOPICS, svc, ok, done, Session } from "./live-lib.mjs";
const find = async (email) => { const { data } = await svc.auth.admin.listUsers({ perPage: 1000 }); const u = data.users.find((x) => x.email === email); return { id: u.id, email }; };
const notes = Object.fromEntries(((await svc.from("notes").select("id,title").in("topic_id", SEED_TOPICS)).data).map((n) => [n.title, n.id]));
const ch = (await svc.from("textbook_chapters").select("id,r2_key").like("title", "TEST%").limit(1).maybeSingle()).data;
const T = Object.fromEntries(((await svc.from("topics").select("id,title").in("id", SEED_TOPICS)).data).map((t) => [t.title.split(" ").pop(), t.id]));
const signed = (html) => [...new Set([...html.replaceAll("\\u0026", "&").replaceAll("&amp;", "&").matchAll(/https:\/\/[^"'\s\\]*r2\.cloudflarestorage\.com\/([^?"'\s\\]+)\?[^"'\s\\]*/g)].map((m) => m[0]))].map((url) => ({ url, key: decodeURIComponent(url.split("r2.cloudflarestorage.com/")[1].split("?")[0]) }));
const pages = async (url) => { const r = await fetch(url); if (r.status !== 200) return -r.status; return (await PDFDocument.load(new Uint8Array(await r.arrayBuffer()))).getPageCount(); };

const F = await new Session(await find("cme.seed.free@gmail.com")).signIn();
const M = await new Session(await find("cme.seed.monthly@gmail.com")).signIn();

const open = (await svc.from("notes").select("id,page_count").eq("plan_tag", "free_preview").eq("status", "published").limit(1).single()).data; // the Free preview is the team's choice and moves
let r = await F.get(`/read/note/${open.id}`);
let s = signed(r.text);
ok("free opens a note of the Free preview (signed URL issued)", r.status === 200 && s.length >= 1 && s[0].key.startsWith("notes/"), s[0]?.key);
ok("the signed URL serves that one PDF, all its pages", (await pages(s[0].url)) === open.page_count, open.page_count);
r = await F.get(`/read/note/${notes["TEST Master Notes — Topic Three"]}`);
ok("free on a paid Master Note: lock card, NO signed URL in the page", r.status === 200 && signed(r.text).length === 0 && /paid plans/.test(r.text));
r = await F.get(`/read/note/${notes["TEST Revision Notes — Topic One"]}`);
ok("free on paid Revision Notes: locked, no URL", signed(r.text).length === 0 && /paid plans/.test(r.text));
r = await M.get(`/read/note/${notes["TEST Master Notes — Topic Three"]}`); s = signed(r.text);
ok("monthly opens a paid Master Note: its own file only", s.length >= 1 && s.every((x) => x.key.startsWith("notes/")) && (await pages(s[0].url)) === 2, s[0]?.key);
r = await M.get(`/read/note/${notes["TEST Revision Notes — Topic One"]}`); s = signed(r.text);
ok("monthly opens paid Revision Notes", s.length >= 1 && (await pages(s[0].url)) === 1, s[0]?.key);
if (ch) {
  r = await M.get(`/read/chapter/${ch.id}?topic=${T.One}`); ok("an old textbook link goes to Notes, never to the chapter", /\/notes(\?|$)/.test(r.loc ?? "") && !r.text.includes(ch.r2_key), r.loc);
  const old = (await svc.from("notes").select("id,page_count,r2_key").like("r2_key", `notes/${ch.id}-%`)).data ?? [];
  r = await M.get(`/read/note/${old[0]?.id}`); const u = signed(r.text);
  ok("each old page range is its own Master Note, with only those pages in the file", old.length === 2 && u.length >= 1 && (await pages(u[0].url)) === old[0].page_count, JSON.stringify(old));
  r = await F.get(`/read/note/${old[0]?.id}`); ok("free: those notes are locked, no URL", signed(r.text).length === 0 && /paid plans/.test(r.text));
}
const tampered = s[0].url.replace(/X-Amz-Signature=[0-9a-f]+/, "X-Amz-Signature=" + "0".repeat(64));
ok("tampered signed URL refused by R2", (await pages(tampered)) < 0);
const unsigned = s[0].url.split("?")[0];
ok("unsigned object URL refused by R2", (await pages(unsigned)) < 0);

r = await M.get(`/read/topic/${T.One}?kind=master&embed=1`);
ok("Tutor mode notes panel, Master Notes: a signed URL, no sidebar", r.status === 200 && signed(r.text).length >= 1 && !/class="sidebar"/.test(r.text));
r = await M.get(`/read/topic/${T.One}?kind=revision&embed=1`);
ok("Tutor mode notes panel, Revision Notes: a signed URL", signed(r.text).length >= 1);
r = await F.get(`/read/topic/${T.One}?kind=revision&embed=1`);
ok("free notes panel, Revision Notes: locked, no URL", signed(r.text).length === 0 && /paid plans/.test(r.text));
const act = (await svc.from("daily_activity").select("notes_opened").eq("student_id", M.user.id)).data;
ok("opening notes is recorded in daily activity", (act ?? []).some((a) => a.notes_opened > 0));
done();

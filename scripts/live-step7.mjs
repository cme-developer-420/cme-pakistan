// Step 7 reader proof (server side) against the TEST seed: plan check before signing, lecture = that file,
// textbook = only the topic's page range (sliced server-side), locked items never get a URL.
import { PDFDocument } from "pdf-lib";
import { svc, ok, done, Session } from "./live-lib.mjs";
const find = async (email) => { const { data } = await svc.auth.admin.listUsers({ perPage: 1000 }); const u = data.users.find((x) => x.email === email); return { id: u.id, email }; };
const notes = Object.fromEntries(((await svc.from("notes").select("id,title").like("title", "TEST%")).data).map((n) => [n.title, n.id]));
const ch = (await svc.from("textbook_chapters").select("id,r2_key").like("title", "TEST%").single()).data;
const T = Object.fromEntries(((await svc.from("topics").select("id,title").like("title", "TEST Topic%")).data).map((t) => [t.title.split(" ").pop(), t.id]));
const signed = (html) => [...new Set([...html.replaceAll("\\u0026", "&").replaceAll("&amp;", "&").matchAll(/https:\/\/[^"'\s\\]*r2\.cloudflarestorage\.com\/([^?"'\s\\]+)\?[^"'\s\\]*/g)].map((m) => m[0]))].map((url) => ({ url, key: decodeURIComponent(url.split("r2.cloudflarestorage.com/")[1].split("?")[0]) }));
const pages = async (url) => { const r = await fetch(url); if (r.status !== 200) return -r.status; return (await PDFDocument.load(new Uint8Array(await r.arrayBuffer()))).getPageCount(); };

const F = await new Session(await find("cme.seed.free@gmail.com")).signIn();
const M = await new Session(await find("cme.seed.monthly@gmail.com")).signIn();

let r = await F.get(`/read/note/${notes["TEST Lecture notes — Topic One"]}`);
let s = signed(r.text);
ok("free opens a free-preview lecture note (signed URL issued)", r.status === 200 && s.length >= 1 && s[0].key.startsWith("notes/"), s[0]?.key);
ok("the signed URL serves that one PDF (3 pages)", (await pages(s[0].url)) === 3);
r = await F.get(`/read/note/${notes["TEST Lecture notes — Topic Three"]}`);
ok("free on a paid lecture note: lock card, NO signed URL in the page", r.status === 200 && signed(r.text).length === 0 && /paid plans/.test(r.text));
r = await F.get(`/read/note/${notes["TEST Revision notes — Topic One"]}`);
ok("free on paid revision notes: locked, no URL", signed(r.text).length === 0 && /paid plans/.test(r.text));
r = await F.get(`/read/chapter/${ch.id}?topic=${T.One}`);
ok("free on textbook notes: locked, no URL", r.status === 200 && signed(r.text).length === 0 && /paid plans/.test(r.text));

r = await M.get(`/read/chapter/${ch.id}?topic=${T.One}`);
s = signed(r.text);
ok("monthly textbook (Topic One, pages 2–3): URL is a derived slice, never the chapter file", s.length >= 1 && s.every((x) => x.key.startsWith(`derived/${ch.id}/`)) && !r.text.includes(ch.r2_key), s[0]?.key);
ok("slice holds exactly the 2 ticked pages", (await pages(s[0].url)) === 2);
ok("page numbering keeps the book's numbers (starts at 2)", /pages 2–3 for this topic/.test(r.text.replace(/<!-- -->/g, "")));
r = await M.get(`/read/chapter/${ch.id}?topic=${T.Two}`);
s = signed(r.text);
ok("same chapter for Topic Two gives its own range (pages 5–6)", (await pages(s[0].url)) === 2 && /pages 5–6/.test(r.text.replace(/<!-- -->/g, "")));
r = await M.get(`/read/chapter/${ch.id}?topic=${T.Three}`);
ok("chapter not ticked to that topic: 404", r.status === 404, r.status);
r = await M.get(`/read/chapter/${ch.id}`);
ok("chapter without a topic: 404 (whole chapter never served)", r.status === 404, r.status);
const tampered = s[0].url.replace(/X-Amz-Signature=[0-9a-f]+/, "X-Amz-Signature=" + "0".repeat(64));
ok("tampered signed URL refused by R2", (await pages(tampered)) < 0);
const unsigned = s[0].url.split("?")[0];
ok("unsigned object URL refused by R2", (await pages(unsigned)) < 0);

r = await M.get(`/read/topic/${T.One}?kind=lecture&embed=1`);
ok("tutor notes panel (lecture) renders with a signed URL, no sidebar", r.status === 200 && signed(r.text).length >= 1 && !/MY LIBRARY/.test(r.text));
r = await M.get(`/read/topic/${T.One}?kind=textbook&embed=1`);
ok("tutor notes panel (textbook) uses the derived slice", signed(r.text).every((x) => x.key.startsWith("derived/")) && signed(r.text).length >= 1);
r = await F.get(`/read/topic/${T.One}?kind=textbook&embed=1`);
ok("free tutor notes panel (textbook) locked, no URL", signed(r.text).length === 0 && /paid plans/.test(r.text));
const act = (await svc.from("daily_activity").select("notes_opened").eq("student_id", M.user.id)).data;
ok("opening notes is recorded in daily activity", (act ?? []).some((a) => a.notes_opened > 0));
done();

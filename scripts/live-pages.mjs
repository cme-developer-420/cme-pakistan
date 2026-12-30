// Live proof: notes open page by page, stay on the device, and stay closed without a plan.
//   node scripts/live-pages.mjs read | rules | store [panel]       BASE=https://... checks the live site. They may run beside each other.
// Each run makes its own TEST topic, note and accounts, and removes them again. `store` runs the server code itself, held to its own TEST note.
import { randomBytes } from "node:crypto";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { env } from "./live-env.mjs";
import { BASE, Session, done, mkUser, ok, openBrowser, rmUser, svc, testId } from "./live-lib.mjs";

for (const k of Object.keys(env)) process.env[k] ??= env[k].replace(/^"|"$/g, "");
register("data:text/javascript," + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === "@/lib/supabase/admin") return { url: "data:text/javascript,export const createAdminClient = () => globalThis.asServer", shortCircuit: true };
  if (spec.startsWith("@/")) return { url: ${JSON.stringify(pathToFileURL(process.cwd() + "/").href)} + spec.slice(2) + ".ts", shortCircuit: true };
  return next(/^next\\/[a-z]+$/.test(spec) ? spec + ".js" : spec, ctx); }`));
const part = process.argv[2] ?? "read", panel = process.argv[3] === "panel", topic = testId(), must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
globalThis.asServer = { from: (t) => { const q = svc.from(t); if (t !== "notes" && t !== "ops_log") return q; const select = q.select.bind(q); q.select = (...a) => (t === "notes" ? select(...a).eq("topic_id", topic) : select(...a).eq("detail->>note", note)); return q; } };
const { storeNote, layNotes } = await import("../lib/admin/publish.ts"), { byPage, readPdf } = await import("../lib/pdf.ts"), { r2Get, r2Put, r2Delete } = await import("../lib/r2.ts");
/** Pages with a picture of about 400 KB each, all on one shared list, as Word and Canva write them. */
async function shared(word, pages) {
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) { const p = d.addPage([595, 842]), img = await d.embedJpg(await sharp(randomBytes(660 * 660 * 3), { raw: { width: 660, height: 660, channels: 3 } }).jpeg({ quality: 70 }).toBuffer()); p.drawText(`TEST ${word} page ${i}. It only exists to test the CME website, it is not teaching.`, { x: 40, y: 780, size: 11, font: f }); p.drawImage(img, { x: 40, y: 300, width: 400, height: 400 }); }
  await d.flush(); const all = d.context.obj({}); for (const p of d.getPages()) for (const [kind, v] of p.node.Resources().entries()) { const x = d.context.lookup(v); if (!x.entries) continue; if (!all.has(kind)) all.set(kind, d.context.obj({})); for (const [k, y] of x.entries()) all.get(kind).set(k, y); }
  const ref = d.context.register(all); for (const p of d.getPages()) p.node.set(PDFName.of("Resources"), ref); return new Uint8Array(await d.save({ useObjectStreams: false }));
}
const PAGES = 14, keys = [], users = []; let b, note;
try {
  const subject = must(await svc.from("subjects").select("id").eq("title", "Physiology").limit(1).single()).id; must(await svc.from("topics").insert({ id: topic, subject_id: subject, title: `TEST topic pages ${part}`, position: 994, status: "active" }).select("id"));
  const boss = await mkUser("pages-boss", "superadmin"); users.push(boss); const bytes = await shared("first", PAGES), info = await readPdf(bytes);
  note = must(await svc.from("notes").insert({ topic_id: topic, kind: "master", title: "TEST notes page by page", r2_key: "pending", page_count: PAGES, text_status: "ready", extracted_text: info.text, author_id: boss.id, status: "waiting_for_checking" }).select("id").single()).id;
  const put = async (key) => { keys.push(key); must(await svc.from("notes").update({ r2_key: key }).eq("id", note).select("id")); return key; }, show = async () => must(await svc.from("notes").update({ status: "published", reviewer_id: boss.id }).eq("id", note).select("id"));

  if (part === "store") {
    const old = await put(`notes/${note}.pdf`); await r2Put(old, bytes, "application/pdf"); await show(); const row = async () => must(await svc.from("notes").select("*").eq("id", note).single()), before = await row();
    const card = must(await svc.from("flashcards").insert({ topic_id: topic, note_id: note, kind: "qa", front: "TEST", back: "TEST", author_id: boss.id }).select("id").single()).id;
    ok("an existing note is laid out in the background", (await layNotes()) === 1); const after = await row(); keys.push(after.r2_key); ok("its name says so, with the length", new RegExp(`^notes/${note}-v\\d+-p\\d+\\.pdf$`).test(after.r2_key), after.r2_key.replace(note, "<id>"));
    ok("nothing else of the note changed", ["title", "status", "page_count", "content_version", "extracted_text", "published_at", "reviewer_id", "text_status"].every((k) => before[k] === after[k]) && !must(await svc.from("flashcards").select("needs_check").eq("id", card).single()).needs_check);
    const laid = await r2Get(after.r2_key), now = await readPdf(laid); ok("the same words on every page", now.pageCount === PAGES && now.pages.every((x, i) => x === info.pages[i])); ok("the length in the name is the length of the file", after.r2_key.endsWith(`-p${laid.length}.pdf`));
    const pics = async (x) => (await PDFDocument.load(x)).context.enumerateIndirectObjects().filter(([, o]) => o.contents?.length > 100_000).map(([, o]) => Buffer.from(o.contents).toString("base64")).sort().join(); ok("every picture is the same, byte for byte", (await pics(laid)) === (await pics(bytes)));
    ok("the old file stays for whoever is reading it", (await r2Get(old)).length === bytes.length); ok("a second night changes nothing", (await layNotes()) === 0 && (await row()).r2_key === after.r2_key);
    must(await svc.from("ops_log").update({ created_at: new Date(Date.now() - 13 * 3_600_000).toISOString() }).eq("detail->>note", note).select("id")); await layNotes(); ok("one night later the old file goes, the new one stays", !(await r2Get(old).catch(() => null)) && (await r2Get(after.r2_key)).length === laid.length);
    const small = await PDFDocument.create(); small.addPage().drawText("TEST a small file with one page. It only exists to test the CME website."); const tiny = new Uint8Array(await small.save()), at = await storeNote(note, tiny, await readPdf(tiny)); keys.push(at); ok("a small file is stored as it came", !/-p\d/.test(at) && Buffer.from(await r2Get(at)).equals(Buffer.from(tiny)));
    const broken = bytes.slice(0, bytes.length - 3000); ok("a damaged file is never made worse", (await byPage(broken, { ...info, pageCount: 99 })) === null); ok("a file that is not a PDF is left alone", (await byPage(randomBytes(300_000), info)) === null);
  } else {
    const u = await mkUser("pages"); users.push(u); const plan = (days) => svc.from("subscriptions").update({ starts_at: new Date(Date.now() - 9 * 864e5).toISOString(), ends_at: new Date(Date.now() + days * 864e5).toISOString() }).eq("student_id", u.id).select("id"); must(await svc.from("subscriptions").insert({ student_id: u.id, plan: "monthly", ends_at: new Date(Date.now() + 864e5).toISOString(), reason: "live check" }).select("id"));
    await put(await storeNote(note, bytes, info)); await show(); const total = Math.ceil((await r2Get(keys[0])).length / 262144);
    b = await openBrowser(); const { js, until, sleep, send } = b; await b.as(await new Session(u).signIn()); await send("Network.enable");
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__asked = []; const f = window.fetch; window.fetch = (u, o) => { if (/cloudflarestorage/.test(String(u))) window.__asked.push(Number(/=(\\d+)-/.exec(o.headers.Range)[1]) / 262144); return f(u, o); };" });
    const url = `${BASE}${panel ? `/read/topic/${topic}?kind=master&embed=1` : `/read/note/${note}`}`, open = async () => { await send("Page.navigate", { url: `${BASE}/welcome` }); await sleep(700); await send("Page.navigate", { url }); await until("location.pathname.startsWith('/read')"); };
    const P = ".pdf-page:not(.loading)", drawn = (n, ms = 60000) => until(`(() => { const p = document.querySelectorAll('${P}')[${n - 1}]; return p?.querySelector('canvas') && p.querySelector('.textLayer span'); })()`, ms), to = (n) => js(`document.querySelectorAll('${P}')[${n - 1}].scrollIntoView({ block: 'start', behavior: 'instant' }); 0`), asked = () => js("window.__asked"), all = async () => { for (const end = Date.now() + 120000; Date.now() < end; await sleep(400)) if ((await js("caches.keys().then((k) => k.find((x) => x.startsWith('note '))).then((k) => caches.open(k)).then((c) => c.keys()).then((k) => k.length)")) >= total) return true; return false; }, words = (n) => js(`document.querySelectorAll('${P}')[${n - 1}].querySelector('.textLayer').innerText`);

    if (part === "read") {
      await open(); ok("page 1 is there", await drawn(1)); let a = await asked(); ok("long before the file is", a.length <= 12 && a.length < total / 2, `${a.length} of ${total} parts asked for`);
      await to(PAGES); const state = await js(`(() => { const p = [...document.querySelectorAll('${P}')], v = p[${PAGES - 1}], spin = v.querySelector('.spin'); return { last: !!v.querySelector('canvas'), ring: spin ? getComputedStyle(spin).display !== 'none' : getComputedStyle(v, '::after').animationName !== 'none', cover: !!document.querySelector('.pdf-page.loading') }; })()`); ok("a far page that is not here yet shows its own small ring, nothing covers the note", !state.last && state.ring && !state.cover, JSON.stringify(state));
      const t = Date.now(); ok("the far page comes before the pages between", await drawn(PAGES)); a = await asked(); ok("while most of the file is still on its way", a.length < total * 0.75, `${Date.now() - t} ms, ${a.length} of ${total} parts`); ok("the right words on it", (await words(PAGES)).includes(`first page ${PAGES}.`));
      await to(2); ok("page 2", await drawn(2)); ok("everything arrives in the background", await all()); a = await asked(); ok("no part is fetched twice", new Set(a).size === a.length, `${a.length} parts`);
      const kept = await js("caches.keys().then((k) => caches.open(k.find((x) => x.startsWith('note ')))).then((c) => c.match('/note-part/0')).then((r) => r.arrayBuffer()).then((x) => new TextDecoder('latin1').decode(x))"); ok("what is kept on the device is not a PDF anybody can open", !/%PDF|xref|endobj/.test(kept));
      await open(); ok("opened again: page 1", await drawn(1)); await to(7); ok("and page 7", await drawn(7)); await sleep(1500); ok("without fetching anything from the storage", (await asked()).length === 0, `${(await asked()).length} parts`);
      ok("no download or open button", await js("![...document.querySelectorAll('a, button')].some((x) => /download|open file|save as/i.test(x.innerText + x.title + (x.ariaLabel ?? '')))"));
      await open(); await drawn(1); await js("window.__stay = document.querySelector('.pdf'); (() => { const now = Date.now; Date.now = () => now() + 31 * 60000; })()"); await to(9); ok("open for half an hour: the plan is checked, then the page comes, nothing moves", await drawn(9) && await js("window.__stay === document.querySelector('.pdf')"));
      await open(); await drawn(1); await all(); await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await js("caches.keys().then((k) => caches.open(k.find((x) => x.startsWith('note ')))).then(async (c) => { for (const r of await c.keys()) await c.delete(r); })"); // the device threw its copy away, as it may
      await to(PAGES);
      ok("no connection: said in a line, the pages stay", await until("document.querySelector('.pdf-lost')", 20000) && await js(`document.querySelectorAll('${P}').length === ${PAGES}`)); await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); ok("back again: the page comes by itself, the line goes", await drawn(PAGES) && await until("!document.querySelector('.pdf-lost')", 20000));
    } else {
      await open(); await drawn(1); await all(); const names = () => js("caches.keys().then((k) => k.filter((x) => x.startsWith('note ')))"), first = await names(); must(await plan(-1));
      await js("(() => { const now = Date.now; Date.now = () => now() + 31 * 60000; document.dispatchEvent(new Event('visibilitychange')); })()"); ok("the plan ends while the note is open: the next check closes it", await until("/part of the paid plans/.test(document.body.innerText)", 30000) && !(await js("!!document.querySelector('.pdf canvas')")));
      await open(); ok("the plan has ended: the note is locked although it is on the device", await until("/part of the paid plans/.test(document.body.innerText)", 30000) && !(await js("!!document.querySelector('.pdf canvas')"))); ok("the locked page carries no link and no key", await js("!/cloudflarestorage|\\\\?\"key\\\\?\":\\\\?\"[A-Za-z0-9+/]{43}=/.test(document.documentElement.innerHTML)"));
      ok("what is on the device cannot be read without the key", !/%PDF/.test(await js("caches.keys().then((k) => caches.open(k.find((x) => x.startsWith('note ')))).then((c) => c.match('/note-part/0')).then((r) => r.text())")));
      must(await plan(1)); await open(); ok("the plan runs again: it opens from the device", await drawn(1) && (await asked()).length === 0);
      const two = await shared("second", PAGES); await put(await storeNote(note, two, await readPdf(two))); await open(); ok("the team replaced the file: the new one is fetched and shown", await drawn(1) && (await words(1)).includes("second page 1.") && (await asked()).length > 0); const left = await names(); ok("the old copy is gone from the device", left.length === 1 && left[0] !== first[0]);
      const other = await mkUser("pages-free"); users.push(other); await b.as(await new Session(other).signIn()); await open(); ok("another account without a plan on the same browser: locked", await until("/part of the paid plans/.test(document.body.innerText)", 30000) && !(await js("!!document.querySelector('.pdf canvas')")));
    }
    ok("no script error in the browser", !b.errors.length, b.errors[0]);
  }
} catch (e) { ok("the run finished", false, e.stack); } finally {
  await b?.close(); if (note) { await svc.from("flashcards").delete().eq("topic_id", topic); await svc.from("content_chunks").delete().eq("source_id", note); await svc.from("ops_log").delete().eq("detail->>note", note); await svc.from("notes").delete().eq("id", note); }
  for (const k of new Set(keys)) await r2Delete(k); const gone = await svc.from("topics").delete().eq("id", topic); if (gone.error) console.log("note: the TEST topic stayed:", gone.error.message); for (const u of users) await rmUser(u);
}
console.log(BASE); done();

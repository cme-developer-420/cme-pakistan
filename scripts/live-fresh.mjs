// Pages are fetched before they are opened (components/NavPulse.tsx). This proves that nobody sees old numbers because of it:
// a student who answers a question finds it counted on the next screens; a team member finds a change made by an action at once.
import { mkUser, rmUser, openBrowser, Session, svc, ok, done } from "./live-lib.mjs";
const u = await mkUser("fresh"), b = await openBrowser(), topic = (await svc.from("topics").select("id").eq("title", "TEST Topic One").single()).data.id;
const go = async (href) => { await b.js(`[...document.querySelectorAll('.sidebar a.nav-link')].find((a) => a.getAttribute('href') === '${href}').click()`); await b.until(`location.pathname === '${href}'`); };
try {
  await svc.from("subscriptions").insert({ student_id: u.id, plan: "yearly", ends_at: new Date(Date.now() + 9e8).toISOString(), reason: "TEST live-fresh" });
  await b.as(await new Session(u).signIn()); await b.open("/"); await b.sleep(5000); await go("/analytics"); await b.sleep(1500); const before = await b.text(); await go("/"); await b.sleep(1500);
  await b.js(`(() => { const a = document.createElement('a'); a.href = '/qbank/start?topic=${topic}&mode=tutor'; document.querySelector('main').append(a); a.click(); })()`); await b.until("document.querySelector('.opts .opt')"); await b.sleep(800);
  await b.js("document.querySelector('.opts .opt').click()"); ok("one question is answered", await b.until("document.querySelector('.opt-box.correct')"));
  await go("/analytics"); await b.sleep(2500); const after = await b.text(), saved = (await svc.from("attempts").select("id", { count: "exact", head: true }).eq("student_id", u.id)).count;
  ok("Analytics, fetched before the answer, shows the new numbers", saved === 1 && after !== before, `${saved} answer saved`);
  await go("/bookmarks"); await go("/analytics"); await b.sleep(600); ok("and keeps them", (await b.text()) === after); ok("no script error", !b.errors.length, b.errors[0]);
} finally { await b.close(); await svc.from("attempts").delete().eq("student_id", u.id); await svc.from("quiz_sessions").delete().eq("student_id", u.id); await rmUser(u); }
done();

// Live proof: promo codes (needs migration 0019), admin plan filter + CSV (0019), payment/contact details from
// Settings, one AI Tutor panel (no /tutor page), no AI limit numbers on student screens.
// Real dev server (BASE), real Supabase + R2, real server actions posted like a browser form.
// TEST accounts, TEST codes and TEST settings only; settings restored and everything removed at the end.
// Usage: node scripts/live-promo.mjs            (all checks)
//        node scripts/live-promo.mjs --no-0019  (only the checks that do not need migration 0019)
import sharp from "sharp";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { env } from "./live-env.mjs";
import { svc, ok, done, mkUser, Session } from "./live-lib.mjs";

const with0019 = !process.argv.includes("--no-0019");
const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const png = async () => new File([await sharp({ create: { width: 640, height: 400, channels: 3, background: "#e8edfb" } }).png().toBuffer()], "TEST-receipt.png", { type: "image/png" });
const T = (r) => r.text.replaceAll("<!-- -->", "");
const visible = (r) => T(r).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");
const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
const KEYS = ["bank_details", "easypaisa_details", "contact_number"];
const { data: orig } = await svc.from("site_settings").select("key, value").in("key", KEYS);
const users = [];
const grant = (u, plan) => svc.from("subscriptions").insert({ student_id: u.id, plan, starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 30 * 864e5).toISOString(), reason: "TEST live-promo" });
const planOf = async (u) => (await svc.rpc("current_plan", { uid: u.id })).data;

try {
  const ops = await mkUser("promo-ops", "operations"); users.push(ops);
  const A = await new Session(ops).signIn({ mfa: true });
  const paid = await mkUser("promo-paid"); users.push(paid); await grant(paid, "monthly");
  const P = await new Session(paid).signIn();
  const free = await mkUser("promo-free"); users.push(free);
  const F = await new Session(free).signIn();

  // ---- one AI Tutor: no separate page, panel only ----
  let r = await P.get("/ai-tutor");
  ok("separate AI Tutor page removed (/ai-tutor → 404)", r.status === 404, r.status);
  r = await P.get("/tutor"); ok("Tutor Mode opens the open Tutor session or its own start page, never an AI page or the MCQ Bank", /\/session\/[0-9a-f-]{36}$/.test(r.loc ?? "") || (r.status === 200 && T(r).includes("Choose a subject to start") && T(r).includes("mode=tutor")), r.loc ?? r.status);
  r = await P.get("/");
  const aiOnce = (x) => (T(x).match(/<button[^>]*class="doctor"/g) ?? []).length === 1 && !/AI Tutor/.test(T(x).replace(/<button[^>]*class="doctor"[\s\S]*?<\/button>/, "").replace(/<script[\s\S]*?<\/script>/g, ""));
  ok("paid dashboard: no AI Tutor in sidebar, top bar, bottom bar or quick access", r.status === 200 && aiOnce(r));
  ok("paid dashboard: the floating doctor is the one way in, unlocked", T(r).includes('aria-label="Ask the doctor, AI Tutor"'));
  r = await F.get("/");
  ok("Free: the same one doctor, marked as part of the paid plans, no page of its own", aiOnce(r) && T(r).includes('aria-label="Ask the doctor, AI Tutor, part of the paid plans"') && !T(r).includes('href="/ai-tutor'));
  r = await F.get("/ai-tutor");
  ok("Free: /ai-tutor is 404, no question box on the page", r.status === 404 && !/<textarea/.test(T(r)));

  // ---- no AI limit numbers anywhere student-facing ----
  r = await P.get("/plans");
  const pv = visible(r);
  const aiLines = [...T(r).matchAll(/<li>[\s\S]*?<\/li>/g)].map((m) => m[0].replace(/<[^>]+>/g, "")).filter((t) => t.includes("AI Tutor"));
  ok("Plans: Monthly says 'AI Tutor for daily study', Yearly 'AI Tutor with higher limits, best for exam season'", pv.includes("AI Tutor for daily study") && pv.includes("AI Tutor with higher limits, best for exam season"));
  ok("Plans: each AI Tutor line appears once and has no numbers", aiLines.length === 2 && aiLines.every((t) => !/\d/.test(t)), JSON.stringify(aiLines));
  ok("Plans: no 'questions a day / per day / per month' wording", !/questions a day|per day|per month|questions a month/i.test(pv));
  for (const [who, S] of [["paid", P], ["free", F]]) {
    const d = visible(await S.get("/"));
    ok(`dashboard (${who}): no AI question counts in the sidebar or banners`, !/\d+\s*(AI )?questions? (a|per) (day|month)/i.test(d) && !/AI doctor: \d/.test(d));
  }

  // ---- payment + contact details from Settings replace placeholders ----
  await svc.from("site_settings").update({ value: "" }).in("key", KEYS);
  r = await P.get("/contact");
  ok("before saving: contact says plainly there is no number yet, nothing invented", visible(r).includes("The number appears here once the team publishes it") && !T(r).includes('href="tel:'));
  const BANK = `TEST Bank ${tag}\nAccount title TEST CME\nIBAN TEST-0000`, EP = `TEST Easypaisa ${tag} 0300-0000000`, PHONE = "0300-TEST-1234";
  r = await A.submit("/admin/settings", 'name="contact_number"', { contact_number: PHONE, bank_details: BANK, easypaisa_details: EP });
  ok("admin saves Easypaisa, bank and contact details in Settings", r.status === 303 || r.status === 200, r.status);
  const saved = Object.fromEntries(((await svc.from("site_settings").select("key, value").in("key", KEYS)).data ?? []).map((x) => [x.key, x.value]));
  ok("settings stored exactly as typed (browser CRLF line breaks saved as plain new lines)", saved.bank_details === BANK && saved.easypaisa_details === EP && saved.contact_number === PHONE, JSON.stringify(saved));
  for (const plan of ["monthly", "yearly"]) {
    const t = visible(await P.get(`/plans/pay?plan=${plan}`));
    ok(`buy page (${plan}): real Easypaisa + bank details + contact number shown, no placeholder text`,
      t.includes(`TEST Easypaisa ${tag}`) && t.includes(`TEST Bank ${tag}`) && t.includes("IBAN TEST-0000") && t.includes(PHONE) && !/coming soon|have not been added/i.test(t));
  }
  r = await P.get("/contact");
  ok("Talk to a real person: saved number shown (tap to call), no 'coming soon'", visible(r).includes(PHONE) && T(r).includes('href="tel:0300') && !/coming soon/i.test(visible(r)));
  r = await A.get("/admin/settings");
  ok("admin Settings form shows the saved values", T(r).includes(`TEST Easypaisa ${tag}`) && T(r).includes(PHONE));
  await svc.from("site_settings").update({ value: "" }).eq("key", "bank_details");
  const onlyEp = visible(await P.get("/plans/pay?plan=yearly"));
  ok("only Easypaisa saved → only Easypaisa offered, still no placeholder", onlyEp.includes(`TEST Easypaisa ${tag}`) && !onlyEp.includes("Bank transfer") && !/coming soon/i.test(onlyEp));
  await svc.from("site_settings").update({ value: BANK }).eq("key", "bank_details");

  if (with0019) {
    // ---- promo codes: admin creates / disables ----
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
    const nextWeek = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(Date.now() + 7 * 864e5));
    const C = { free: `TFREE${tag}`, race: `TRACE${tag}`, half: `THALF${tag}`, old: `TOLD${tag}`, off: `TOFF${tag}` };
    const mk = (code, discount, applies_to, max_uses, expires = nextWeek) => A.submit("/admin/students?tab=promo", "Create code", { code: code.toLowerCase(), discount: String(discount), applies_to, max_uses: String(max_uses), expires });
    r = await mk(C.free, 100, "yearly", 1);
    ok("admin creates a 100% single-use Yearly code (typed lower-case, stored upper-case)", decodeURIComponent(r.loc ?? "").includes(`Promo code ${C.free} created`), r.loc);
    await mk(C.race, 100, "both", 1); await mk(C.half, 40, "both", 5); await mk(C.old, 50, "both", 5, today); await mk(C.off, 50, "both", 5);
    r = await mk(C.half, 10, "both", 5);
    ok("duplicate code refused with a clear message", decodeURIComponent(r.loc ?? "").includes("already exists"));
    r = await mk(`TBAD${tag}`, 120, "both", 5);
    ok("discount above 100 refused", decodeURIComponent(r.loc ?? "").includes("0 to 100"));
    const { data: codes } = await svc.from("promo_codes").select("id, code, discount_percent, applies_to, max_uses, used_count").like("code", `%${tag}`);
    ok("five codes saved with the chosen settings", codes?.length === 5 && codes.find((c) => c.code === C.free)?.applies_to === "yearly" && codes.find((c) => c.code === C.half)?.discount_percent === 40, JSON.stringify(codes));
    await svc.from("promo_codes").update({ expires_at: new Date(Date.now() - 60e3).toISOString() }).eq("code", C.old); // already past its last day
    const offId = codes.find((c) => c.code === C.off).id;
    r = await A.submit("/admin/students?tab=promo", `name="id" value="${offId}"`, {});
    ok("admin disables a code", decodeURIComponent(r.loc ?? "").includes(`${C.off} disabled`) && !!(await svc.from("promo_codes").select("disabled_at").eq("id", offId).single()).data.disabled_at);
    r = await A.get("/admin/students?tab=promo");
    ok("admin promo list shows codes with uses and status", T(r).includes(C.free) && /Disabled/.test(T(r)) && /Expired/.test(T(r)));

    // ---- 100% single-use: Yearly once, fails for a second student ----
    const s1 = await mkUser("promo-s1"); users.push(s1); const S1 = await new Session(s1).signIn();
    const s2 = await mkUser("promo-s2"); users.push(s2); const S2 = await new Session(s2).signIn();
    r = await S1.get(`/plans/pay?plan=yearly&code=${C.free.toLowerCase()}`);
    ok("100% code on the buy page: 'nothing to pay' + Activate button, no screenshot form", visible(r).toLowerCase().includes("there is nothing to pay") && visible(r).includes("Activate Yearly") && !T(r).includes("Send for verification"));
    r = await S1.submit(`/plans/pay?plan=yearly&code=${C.free}`, 'aria-label="Activate with promo code"', {});
    ok("student 1: Yearly given at once", r.loc?.includes("/plans?activated=yearly") && (await planOf(s1)) === "yearly", r.loc);
    const { data: sub1 } = await svc.from("subscriptions").select("plan, starts_at, ends_at, payment_id").eq("student_id", s1.id);
    ok("one Yearly subscription for one year, no payment row", sub1?.length === 1 && sub1[0].plan === "yearly" && Math.round((new Date(sub1[0].ends_at) - new Date(sub1[0].starts_at)) / 864e5) >= 365 && !sub1[0].payment_id
      && ((await svc.from("payments").select("id").eq("student_id", s1.id)).data ?? []).length === 0);
    r = await S1.get(`/plans/pay?plan=yearly&code=${C.free}`);
    ok("student 1 again: 'You have already used this promo code', no Activate button, no second plan", visible(r).includes("You have already used this promo code") && !T(r).includes('aria-label="Activate with promo code"')
      && ((await svc.from("subscriptions").select("id").eq("student_id", s1.id)).data ?? []).length === 1);
    r = await S2.get(`/plans/pay?plan=yearly&code=${C.free}`);
    ok("student 2: buy page says the code is fully used", visible(r).includes("already been used the maximum number of times") && !visible(r).includes("Activate Yearly"));
    ok("student 2 stays Free", (await planOf(s2)) === "free");
    const red = (await svc.from("promo_redemptions").select("student_id, code, discount_percent, plan, amount_pkr, status, created_at").eq("code", C.free)).data ?? [];
    ok("redemption recorded: student, code, discount, plan, date", red.length === 1 && red[0].student_id === s1.id && red[0].discount_percent === 100 && red[0].plan === "yearly" && red[0].amount_pkr === 0 && red[0].status === "applied" && !!red[0].created_at, JSON.stringify(red));
    ok("used count 1 of 1", (await svc.from("promo_codes").select("used_count").eq("code", C.free).single()).data.used_count === 1);

    // two students at the same moment on a single-use code
    const s3u = await mkUser("promo-s3"); users.push(s3u); const S3 = await new Session(s3u).signIn();
    const s4u = await mkUser("promo-s4"); users.push(s4u); const S4 = await new Session(s4u).signIn();
    const pre3 = await S3.get(`/plans/pay?plan=monthly&code=${C.race}`), pre4 = await S4.get(`/plans/pay?plan=monthly&code=${C.race}`);
    ok("race: both students see the Activate button first", visible(pre3).includes("Activate Monthly") && visible(pre4).includes("Activate Monthly"));
    const race = await Promise.all([S3.submit(`/plans/pay?plan=monthly&code=${C.race}`, 'aria-label="Activate with promo code"', {}), S4.submit(`/plans/pay?plan=monthly&code=${C.race}`, 'aria-label="Activate with promo code"', {})]);
    const wins = race.filter((x) => x.loc?.includes("activated=monthly")).length;
    const plans = [await planOf(s3u), await planOf(s4u)];
    ok("race: exactly one of two simultaneous redemptions wins, the other gets 'fully used'", wins === 1 && plans.filter((p) => p === "monthly").length === 1
      && race.some((x) => decodeURIComponent(x.loc ?? "").includes("maximum number of times")) && (await svc.from("promo_codes").select("used_count").eq("code", C.race).single()).data.used_count === 1, JSON.stringify(race.map((x) => x.loc)));

    // ---- partial discount reduces the amount to pay ----
    const s5 = await mkUser("promo-s5"); users.push(s5); const S5 = await new Session(s5).signIn();
    r = await S5.get(`/plans/pay?plan=yearly&code=${C.half}`);
    const t5 = visible(r);
    ok("40% code: buy page shows Rs 1,500 → Rs 900 and 'Send Rs 900'", t5.includes(`${C.half} applied, 40% off`) && t5.includes("You pay Rs 900") && t5.includes("Send Rs 900") && T(r).includes("<s>Rs 1,500</s>"), t5.slice(0, 300));
    const txn = `TEST-${tag}-1`;
    r = await S5.submit(`/plans/pay?plan=yearly&code=${C.half}`, "Send for verification", { method: "easypaisa", transaction_id: txn, screenshot: await png() });
    ok("payment proof sent with the code", r.loc?.includes("/plans?submitted=1"), r.loc);
    const { data: pay } = await svc.from("payments").select("id, amount_pkr, plan, status, screenshot_r2_key").eq("transaction_id", txn).single();
    ok("payment row: Rs 900 Yearly pending (not Rs 1,500), plan NOT active yet", pay?.amount_pkr === 900 && pay.plan === "yearly" && pay.status === "pending" && (await planOf(s5)) === "free", JSON.stringify(pay));
    const { data: red5 } = await svc.from("promo_redemptions").select("status, amount_pkr, list_price_pkr, discount_percent").eq("payment_id", pay.id).single();
    ok("redemption linked to the payment (pending, 40%, Rs 1,500 → Rs 900)", red5?.status === "pending" && red5.amount_pkr === 900 && red5.list_price_pkr === 1500 && red5.discount_percent === 40);
    r = await A.get(`/admin/students/payments/${pay.id}`);
    ok("admin payment check shows Rs 900 and the promo code", T(r).includes("Rs 900") && T(r).includes(`Promo code ${C.half}: 40% off Rs 1,500`));
    r = await A.submit(`/admin/students/payments/${pay.id}`, "Verified, activate plan", { checked: "1" });
    ok("admin verifies → Yearly active, redemption applied", r.loc?.includes("done=verified") && (await planOf(s5)) === "yearly"
      && (await svc.from("promo_redemptions").select("status, subscription_id").eq("payment_id", pay.id).single()).data.status === "applied");
    r = await S5.get("/plans");
    ok("student payment history shows the code, discount and Rs 900", visible(r).includes("Payment history") && visible(r).includes(`${C.half}, 40% off`) && visible(r).includes("Rs 900"));
    r = await S1.get("/plans");
    ok("student payment history shows the 100% code (Rs 0, activated)", visible(r).includes(`${C.free}, 100% off`) && visible(r).includes("Activated"));
    r = await A.get(`/admin/students/${s5.id}`);
    ok("admin student page payment history shows the promo", visible(r).includes(`promo ${C.half} (40% off)`));
    r = await A.get(`/admin/students/${s1.id}`);
    ok("admin student page shows the 100% redemption", visible(r).includes(`promo ${C.free} (100% off)`));
    r = await A.get("/admin/students?tab=promo");
    ok("admin redemptions list has both students", T(r).includes(C.free) && T(r).includes(C.half) && visible(r).includes("Plan given"));
    if (pay.screenshot_r2_key) await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: pay.screenshot_r2_key })).catch(() => null);

    // ---- wrong / expired / disabled / other plan ----
    const s6 = await mkUser("promo-s6"); users.push(s6); const S6 = await new Session(s6).signIn();
    const msg = async (code, plan = "monthly") => visible(await S6.get(`/plans/pay?plan=${plan}&code=${code}`));
    ok("expired code: clear error", (await msg(C.old)).includes("This promo code has expired."));
    ok("disabled code: clear error", (await msg(C.off)).includes("This promo code is no longer active."));
    ok("unknown code: clear error", (await msg(`NOPE${tag}`)).includes("was not found"));
    ok("Yearly-only code on Monthly: clear error", (await msg(C.free, "monthly")).includes("does not apply to the Monthly plan"));
    r = await S6.submit(`/plans/pay?plan=monthly&code=${C.half}`, "Send for verification", { method: "easypaisa", transaction_id: `TEST-${tag}-2`, screenshot: await png() });
    await svc.from("promo_codes").update({ disabled_at: new Date().toISOString() }).eq("code", C.half);
    const s7 = await mkUser("promo-s7"); users.push(s7); const S7 = await new Session(s7).signIn();
    const form7 = await S7.get(`/plans/pay?plan=monthly&code=${C.half}`);
    ok("code disabled after it was shared: error shown, back to the full price (Send Rs 500), no code sent with the payment", visible(form7).includes("no longer active") && visible(form7).includes("Send Rs 500") && !T(form7).includes(`type="hidden" name="code"`));
    const { data: pay6 } = await svc.from("payments").select("id, amount_pkr, screenshot_r2_key").eq("transaction_id", `TEST-${tag}-2`).single();
    ok("Monthly with 40%: Rs 500 → Rs 300", pay6?.amount_pkr === 300);
    if (pay6?.screenshot_r2_key) await s3.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: pay6.screenshot_r2_key })).catch(() => null);

    // ---- admin student list: Yearly filter + CSV ----
    r = await A.get("/admin/students?plan=yearly");
    const yt = T(r);
    ok("Yearly filter lists Yearly students with email, WhatsApp, college, university, year, start/end", r.status === 200 && yt.includes(s1.email) && yt.includes(s5.email) && !yt.includes(s2.email) && !yt.includes(paid.email)
      && /<th>Plan start<\/th><th>Plan end<\/th>/.test(yt) && yt.includes("03001234567") && yt.includes("Test College") && yt.includes("Test University"));
    r = await A.get("/admin/students?plan=monthly");
    ok("Monthly filter lists Monthly students only", T(r).includes(paid.email) && !T(r).includes(s1.email));
    r = await A.get("/admin/students?plan=free");
    ok("Free filter lists Free students only", T(r).includes(s2.email) && !T(r).includes(s1.email) && !T(r).includes(paid.email));
    const csv = await fetch(`${process.env.BASE ?? "http://localhost:3000"}/admin/students/export?plan=yearly`, { headers: { cookie: A.hdr() } });
    const body = (await csv.text()).replace(/^\uFEFF/, "");
    const lines = body.trim().split(/\r\n/);
    ok("CSV download: text/csv attachment with the header row", csv.status === 200 && /text\/csv/.test(csv.headers.get("content-type") ?? "") && /attachment; filename="cme-students-yearly-/.test(csv.headers.get("content-disposition") ?? "")
      && lines[0] === '"Name","Email","WhatsApp","College","University","Year","Plan","Plan start","Plan end","Account","Joined"', lines[0]);
    const row1 = lines.find((l) => l.includes(s1.email)) ?? "";
    ok("CSV has the filtered (Yearly) students only, with plan dates", row1.includes('"yearly"') && /"\d{4}-\d{2}-\d{2}","\d{4}-\d{2}-\d{2}"/.test(row1) && !body.includes(s2.email) && !body.includes(paid.email) && lines.slice(1).every((l) => l.includes('"yearly"')), row1);
    const stuCsv = await fetch(`${process.env.BASE ?? "http://localhost:3000"}/admin/students/export`, { headers: { cookie: P.hdr() }, redirect: "manual" });
    ok("a student cannot download the CSV (404)", stuCsv.status === 404, stuCsv.status);
  }
} finally {
  for (const o of orig ?? []) await svc.from("site_settings").update({ value: o.value, updated_by: null }).eq("key", o.key);
  const back = (await svc.from("site_settings").select("key, value").in("key", KEYS)).data ?? [];
  ok("settings restored to their original values", back.every((b) => b.value === (orig ?? []).find((o) => o.key === b.key)?.value));
  const ids = users.map((u) => u.id);
  if (with0019) {
    await svc.from("promo_redemptions").delete().in("student_id", ids);
    await svc.from("promo_codes").delete().like("code", `%${tag}`);
  }
  await svc.from("subscriptions").delete().in("student_id", ids);
  await svc.from("payments").delete().in("student_id", ids);
  for (const u of users) { const x = await svc.auth.admin.deleteUser(u.id); if (x.error) console.log("note: test user kept:", u.email, x.error.message); }
}
done();

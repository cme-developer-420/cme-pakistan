// Step 9 live proof: payment submit → pending → admin verify/reject → activation + audit → screenshot purge.
// Real dev server (BASE), real Supabase + R2, real server actions (posted like a browser form).
// TEST accounts and TEST site_settings values only; originals restored at the end. Needs migration 0016.
// Usage: node scripts/live-step9.mjs
import sharp from "sharp";
import { S3Client, HeadObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { env } from "./live-env.mjs";
import { createClient } from "@supabase/supabase-js";
import { BASE, URL_, ANON, PASS, svc, ok, done, mkUser, rmUser, Session } from "./live-lib.mjs";

const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const exists = async (Key) => { try { await s3.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key })); return true; } catch { return false; } };
const listCount = async (Prefix) => (await s3.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, Prefix }))).KeyCount ?? 0;
const png = async () => new File([await sharp({ create: { width: 640, height: 400, channels: 3, background: "#e8edfb" } }).png().toBuffer()], "TEST-receipt.png", { type: "image/png" });
// React separates adjacent text nodes with <!-- --> in server HTML; compare visible text.
const T = (r) => r.text.replaceAll("<!-- -->", "");
const rnd = () => Math.random().toString(36).slice(2, 8).toUpperCase();

const { data: orig } = await svc.from("site_settings").select("key, value").in("key", ["bank_details", "easypaisa_details"]);
const users = [];
try {
  // Empty details → no form, neutral state.
  await svc.from("site_settings").update({ value: "" }).in("key", ["bank_details", "easypaisa_details"]);
  const stu = await mkUser("pay"); users.push(stu);
  const S = await new Session(stu).signIn();
  let r = await S.get("/plans/pay?plan=yearly");
  ok("no account details in settings → plain statement, no form, never invented numbers", r.status === 200 && r.text.includes("Payments open when the team publishes its Easypaisa and bank accounts") && !r.text.includes("Send for verification"));

  await svc.from("site_settings").update({ value: "TEST Easypaisa placeholder — not a real account" }).eq("key", "easypaisa_details");
  await svc.from("site_settings").update({ value: "TEST Bank placeholder — not a real account" }).eq("key", "bank_details");
  r = await S.get("/plans/pay?plan=yearly");
  ok("pay page shows amount + both account details from settings", T(r).includes("Rs 1,500") && T(r).includes("TEST Easypaisa placeholder") && T(r).includes("TEST Bank placeholder"));

  const txn = `TEST-${rnd()}`;
  r = await S.submit("/plans/pay?plan=yearly", "Send for verification", { method: "easypaisa", transaction_id: "x!", screenshot: await png() });
  ok("invalid transaction ID refused with a plain message", r.status === 303 && decodeURIComponent(r.loc ?? "").includes("Enter the transaction ID"));
  r = await S.submit("/plans/pay?plan=yearly", "Send for verification", { method: "easypaisa", transaction_id: txn, screenshot: await png() });
  ok("submit → redirected to Plans with confirmation", r.status === 303 && r.loc?.includes("/plans?submitted=1"), r.loc);
  const { data: pay } = await svc.from("payments").select("*").eq("transaction_id", txn).single();
  ok("payment row pending with Rs 1,500 yearly, screenshot private in R2 (compressed webp)", pay?.status === "pending" && pay.amount_pkr === 1500 && pay.plan === "yearly" && pay.screenshot_r2_key?.startsWith(`payments/${stu.id}/`) && pay.screenshot_r2_key.endsWith(".webp") && (await exists(pay.screenshot_r2_key)));
  ok("submitting does NOT activate the plan", (await svc.rpc("current_plan", { uid: stu.id })).data === "free");
  r = await S.get("/plans");
  ok("student sees 'Pending verification'", r.text.includes("Pending verification"));
  r = await S.get("/plans/pay?plan=yearly");
  ok("pay page shows pending state instead of the form", r.text.includes("waiting for the team to check it") && !r.text.includes("Send for verification"));

  // Second student: duplicate transaction ID → refused, no orphaned upload.
  const stu2 = await mkUser("pay2"); users.push(stu2);
  const S2 = await new Session(stu2).signIn();
  r = await S2.submit("/plans/pay?plan=monthly", "Send for verification", { method: "bank", transaction_id: ` ${txn.toLowerCase()} `, screenshot: await png() });
  ok("same transaction ID (any case/spaces) refused for another student", decodeURIComponent(r.loc ?? "").includes("already been submitted"), r.loc);
  ok("refused upload leaves no orphaned R2 object", (await listCount(`payments/${stu2.id}/`)) === 0);

  // Students can't read keys or reach the admin page; unsigned R2 URL refused.
  const direct = createClient(URL_, ANON, { auth: { persistSession: false } });
  await direct.auth.signInWithPassword({ email: stu2.email, password: PASS });
  const asStudent = await direct.from("payments").select("screenshot_r2_key");
  ok("student API cannot read screenshot keys (column grant)", !!asStudent.error, asStudent.error?.message);
  r = await S2.get(`/admin/students/payments/${pay.id}`);
  ok("student opening the admin payment page gets 404", r.status === 404);
  const unsigned = await fetch(`https://${env.R2_BUCKET}.${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${pay.screenshot_r2_key}`);
  ok("screenshot cannot be fetched without a signed link", unsigned.status === 400 || unsigned.status === 403, unsigned.status);

  // Admin (operations + MFA).
  const ops = await mkUser("ops", "operations"); users.push(ops);
  const A = await new Session(ops).signIn({ mfa: true });
  r = await A.get("/admin/students?tab=payments");
  ok("admin queue lists the waiting payment with transaction ID", r.status === 200 && r.text.includes(txn));
  r = await A.get(`/admin/students/payments/${pay.id}`);
  const shot = /src="(https:[^"]+X-Amz-Signature[^"]+)"/.exec(r.text)?.[1]?.replaceAll("&amp;", "&");
  ok("admin sees screenshot via short-lived signed link, side by side with amount + transaction ID", !!shot && T(r).includes("Rs 1,500") && T(r).includes(txn) && /X-Amz-Expires=300/.test(shot ?? ""));
  ok("signed screenshot link works for the admin", shot ? (await fetch(shot)).status === 200 : false);
  r = await A.submit(`/admin/students/payments/${pay.id}`, "Verified, activate plan", {});
  ok("verify without ticking 'checked the receiving account' is refused", decodeURIComponent(r.loc ?? "").includes("Tick that you checked"));
  r = await A.submit(`/admin/students/payments/${pay.id}`, "Verified, activate plan", { checked: "1" });
  ok("one-click verify → back to queue", r.loc?.includes("done=verified"), r.loc);
  const { data: after } = await svc.from("payments").select("status, verified_by, verified_at, screenshot_purge_after").eq("id", pay.id).single();
  const { data: subs } = await svc.from("subscriptions").select("plan, starts_at, ends_at, granted_by").eq("payment_id", pay.id);
  ok("payment verified by that admin, plan Yearly active for one year", after.status === "verified" && after.verified_by === ops.id && subs.length === 1 && subs[0].plan === "yearly" &&
    Math.round((new Date(subs[0].ends_at) - new Date(subs[0].starts_at)) / 864e5) >= 365 && (await svc.rpc("current_plan", { uid: stu.id })).data === "yearly");
  const { data: aud } = await svc.from("audit_log").select("action, actor_id").in("target_id", [pay.id]).order("id");
  ok("audit: submitted (student) + verified (admin)", aud.some((a) => a.action === "payment.submitted" && a.actor_id === stu.id) && aud.some((a) => a.action === "payment.verified" && a.actor_id === ops.id), JSON.stringify(aud));
  const { count: actAud } = await svc.from("audit_log").select("id", { count: "exact", head: true }).eq("action", "plan.activated").eq("actor_id", ops.id);
  ok("audit: plan.activated recorded with who", (actAud ?? 0) >= 1);
  const again = await svc.rpc("verify_payment", { p_payment: pay.id, p_admin: ops.id, p_retention_days: 30 });
  ok("verifying again cannot activate twice", again.data === "already_verified" && (await svc.from("subscriptions").select("id").eq("payment_id", pay.id)).data.length === 1);
  r = await S.get("/plans");
  ok("student now sees Yearly active until date", T(r).includes("Yearly plan is active until"));

  // Reject with reason → student sees reason + retry.
  const txn2 = `TEST-${rnd()}`;
  await S2.submit("/plans/pay?plan=monthly", "Send for verification", { method: "bank", transaction_id: txn2, screenshot: await png() });
  const { data: pay2 } = await svc.from("payments").select("id, screenshot_r2_key").eq("transaction_id", txn2).single();
  r = await A.submit(`/admin/students/payments/${pay2.id}`, "Reason the student will see", { reason: "TEST: amount not found in the account" });
  ok("reject with reason", r.loc?.includes("done=rejected"), r.loc);
  r = await S2.get("/plans");
  ok("student sees the rejection reason and a retry path; still Free", r.text.includes("TEST: amount not found in the account") && r.text.includes("Try again") && (await svc.rpc("current_plan", { uid: stu2.id })).data === "free");

  // Retention purge (short test value): screenshot gone from R2, record + audit kept.
  await svc.from("payments").update({ screenshot_purge_after: new Date(Date.now() - 1000).toISOString() }).in("id", [pay.id, pay2.id]);
  const cron = await fetch(`${BASE}/api/cron/cleanup`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
  const rep = await cron.json();
  const { data: purged } = await svc.from("payments").select("status, transaction_id, verified_by, screenshot_r2_key, screenshot_purged_at").in("id", [pay.id, pay2.id]);
  ok("cleanup purged both screenshots from R2", rep.screenshots >= 2 && !(await exists(pay.screenshot_r2_key)) && !(await exists(pay2.screenshot_r2_key)), JSON.stringify(rep));
  ok("payment records kept permanently (status, txn, verifier) with key cleared", purged.length === 2 && purged.every((p) => p.screenshot_r2_key === null && p.screenshot_purged_at && p.transaction_id && p.verified_by === ops.id));
  r = await A.get(`/admin/students/payments/${pay.id}`);
  ok("admin page says screenshot deleted after retention (record kept)", r.text.includes("Screenshot deleted after the retention period"));
} finally {
  for (const o of orig ?? []) await svc.from("site_settings").update({ value: o.value }).eq("key", o.key);
  for (const u of users) {
    const { data: ps } = await svc.from("payments").select("id, screenshot_r2_key").eq("student_id", u.id);
    await svc.from("subscriptions").delete().eq("student_id", u.id);
    for (const p of ps ?? []) await svc.from("payments").delete().eq("id", p.id);
    await rmUser(u);
  }
}
done();

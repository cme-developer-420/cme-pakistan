// Usage: node scripts/make-admin.mjs <email> <author|reviewer|student_review|superadmin|student>
// Run by Faizan on his laptop (uses .env.local). First superadmin must be set this way.
import { createClient } from "@supabase/supabase-js";
import { env } from "./live-env.mjs";
const [email, role] = process.argv.slice(2);
if (!email || !["author", "reviewer", "student_review", "superadmin", "student"].includes(role)) {
  console.error("Usage: node scripts/make-admin.mjs <email> <author|reviewer|student_review|superadmin|student>"); process.exit(1);
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: list, error } = await db.auth.admin.listUsers({ perPage: 1000 });
if (error) throw error;
const u = list.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
if (!u) { console.error("No account with that email. Sign up on the site first."); process.exit(1); }
const { error: e2 } = await db.from("profiles").update({ role }).eq("id", u.id);
if (e2) throw e2;
await db.from("audit_log").insert({ actor_id: u.id, action: "profile.role_set_by_script", target_type: "profiles", target_id: u.id, detail: { role } });
console.log(`Done: ${email} is now ${role}.`);

// Live Supabase check (no secrets printed): structure seed, RLS as anon, service role access.
import { createClient } from "@supabase/supabase-js";
import { env } from "./live-env.mjs";
const u = env.NEXT_PUBLIC_SUPABASE_URL;
const svc = createClient(u, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(u, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
for (const t of ["years", "blocks", "modules", "subjects", "topics"]) {
  const { count, error } = await svc.from(t).select("*", { count: "exact", head: true });
  console.log("service", t, error ? "ERR " + error.message : count);
}
for (const t of ["profiles", "mcqs", "notes", "years", "site_settings"]) {
  const { data, error } = await anon.from(t).select("id").limit(1);
  console.log("anon", t, error ? "denied" : `rows=${data.length}`);
}
const { data: ext } = await svc.rpc("topic_mcq_count", { p_topic: "00000000-0000-0000-0000-000000000000" });
console.log("rpc ok:", ext);

import { createClient } from "@supabase/supabase-js";
import { env } from "./live-env.mjs";
const u = env.NEXT_PUBLIC_SUPABASE_URL;
const svc = createClient(u, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: prof } = await svc.from("profiles").select("*").ilike("display_name", "TEST%");
console.log("profiles:", JSON.stringify(prof.map(({ id, ...r }) => r)));
const { data: dev } = await svc.from("devices").select("device_class,revoked_at,label").limit(10);
console.log("devices:", JSON.stringify(dev));

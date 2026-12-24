import { createAdminClient } from "@/lib/supabase/admin";
import { r2Ping } from "@/lib/r2";

export type Conn = "connected" | "not_set_up" | "error";

export async function connectionStatus(): Promise<{ database: Conn; storage: Conn; ai: Conn }> {
  const db = createAdminClient();
  const configured = !!(process.env.AI_API_KEY && process.env.AI_BASE_URL && process.env.AI_MODEL);
  // Configured but the provider refused/timed out within the last hour (e.g. daily capacity used up) → shown as a problem.
  const [{ error }, { count: aiProblems }, storage] = await Promise.all([
    db.from("site_settings").select("key").limit(1),
    configured ? db.from("ops_log").select("id", { count: "exact", head: true }).eq("kind", "ai_provider").gte("created_at", new Date(Date.now() - 3_600_000).toISOString()) : { count: 0 },
    r2Ping(),
  ]);
  const ai: Conn = !configured ? "not_set_up" : aiProblems ? "error" : "connected";
  return { database: error ? "error" : "connected", storage, ai };
}

export const connLabel: Record<Conn, string> = {
  connected: "Connected", not_set_up: "Not set up yet", error: "Problem — please tell Faizan",
};

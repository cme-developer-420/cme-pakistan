import { createAdminClient } from "@/lib/supabase/admin";
import { r2Ping } from "@/lib/r2";

export type Conn = "connected" | "not_set_up" | "error";

export async function connectionStatus(): Promise<{ database: Conn; storage: Conn; ai: Conn }> {
  const db = createAdminClient();
  const { error } = await db.from("site_settings").select("key").limit(1);
  const ai = process.env.AI_API_KEY && process.env.AI_BASE_URL && process.env.AI_MODEL ? "connected" : "not_set_up";
  return { database: error ? "error" : "connected", storage: await r2Ping(), ai };
}

export const connLabel: Record<Conn, string> = {
  connected: "Connected", not_set_up: "Not set up yet", error: "Problem — please tell Faizan",
};

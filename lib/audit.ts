import { createAdminClient } from "@/lib/supabase/admin";

/** Append to audit_log for actions the database triggers do not already cover. */
export async function audit(actor: string, action: string, targetType: string, targetId: string | null, detail: Record<string, unknown> = {}) {
  await createAdminClient().from("audit_log").insert({
    actor_id: actor, action, target_type: targetType, target_id: targetId, detail,
  });
}

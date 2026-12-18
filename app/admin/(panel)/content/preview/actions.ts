"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export async function savePreview(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const mcqs = fd.getAll("mcq").map(String), notes = fd.getAll("note").map(String);
  const { error } = await createAdminClient().rpc("set_free_preview", { mcq_ids: mcqs, note_ids: notes });
  if (error) redirect(`/admin/content/preview?error=${encodeURIComponent(error.message)}`);
  await audit(me.id, "free_preview.changed", "free_preview", "all", { mcqs: mcqs.length, notes: notes.length });
  redirect("/admin/content/preview?saved=1");
}

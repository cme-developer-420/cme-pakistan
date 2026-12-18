"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { runCleanup } from "@/lib/admin/cleanup";

export async function cleanupNow() {
  await requireAdmin(["superadmin"]);
  await runCleanup();
  revalidatePath("/admin");
}

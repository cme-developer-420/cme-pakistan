"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

const TABLE = { mcq: "mcqs", note: "notes", card: "flashcards" } as const;

/** A Student Review account says whether an item is right. It changes nothing on the item itself. */
export async function sendReport(fd: FormData) {
  const me = await requireAdmin(["student_review", "superadmin"]), db = createAdminClient();
  const kind = String(fd.get("kind")) as keyof typeof TABLE, id = String(fd.get("id")), verdict = String(fd.get("verdict")), comment = String(fd.get("comment") ?? "").trim() || null;
  if (!Object.hasOwn(TABLE, kind) || !/^[0-9a-f-]{36}$/.test(id)) redirect("/admin/review");
  const back = `/admin/review/${kind}/${id}`, say = (error: string) => redirect(`${back}?error=${encodeURIComponent(error)}`);
  const { data: item } = await db.from(TABLE[kind]).select("topic_id").eq("id", id).in("status", ["published", "waiting_for_checking"]).maybeSingle();
  if (!item) redirect("/admin/review");
  if (verdict !== "right" && verdict !== "wrong") say("Choose Correct or Not correct.");
  if (verdict === "wrong" && !comment) say("Please write what is wrong.");
  const { error } = await db.from("review_reports").insert({ reviewer_id: me.id, kind, item_id: id, is_correct: verdict === "right", comment, status: verdict === "right" && !comment ? "done" : "open" }); // "all good" needs nobody's action
  if (error) say("The report was not saved. Please try again.");
  await audit(me.id, "review.reported", TABLE[kind], id, { correct: verdict === "right" });
  revalidatePath("/admin/review");
  redirect(`/admin/review?topic=${item!.topic_id}&sent=1`);
}

export async function closeReport(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]), id = String(fd.get("id"));
  if (/^[0-9a-f-]{36}$/.test(id)) await createAdminClient().from("review_reports").update({ status: "done", handled_by: me.id }).eq("id", id);
  revalidatePath("/admin/review/reports");
}

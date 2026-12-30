"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { indexSource } from "@/lib/ai/chunks";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { applyEdit, mustOpen, openedBy } from "@/lib/admin/publish";
import { audit } from "@/lib/audit";

const TABLE = { mcq: "mcqs", note: "notes", mock: "mock_exams", card: "flashcards", edit: "content_edits" } as const;
type Kind = keyof typeof TABLE;

export type CheckMsg = { error?: string };

/** One waiting item goes live. The database checks again who may publish it. */
async function publish(kind: Kind, id: string, reviewer: string): Promise<string | null> {
  if (kind === "edit") return applyEdit(id, reviewer);
  const { error } = await createAdminClient().from(TABLE[kind]).update({ status: "published", reviewer_id: reviewer, review_note: null, ...(kind === "card" && { needs_check: false }) }).eq("id", id).eq("status", "waiting_for_checking");
  if (error) return error.message.replace(/^.*?: /, "");
  if (kind === "note") after(() => indexSource(id).catch(() => null)); // in the background: AI passages; cron retries on failure
  return null;
}

/** Publish. Authors and reviewers never publish their own work, a superadmin may; the database checks the same (0024). */
export async function publishItem(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const kind = String(fd.get("kind")) as Kind, id = String(fd.get("id"));
  const db = createAdminClient();
  let err: string | null = null;
  if (kind in TABLE) {
    const { data: row } = await db.from(TABLE[kind]).select("author_id").eq("id", id).single();
    err = row?.author_id === me.id && me.role !== "superadmin" ? "You wrote this, so someone else must publish it." : await publish(kind, id, me.id);
  }
  revalidatePath("/admin/check");
  redirect(err ? `/admin/check/${kind}/${id}?error=${encodeURIComponent(err)}` : "/admin/check?published=1");
}

export async function sendBack(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const kind = String(fd.get("kind")) as Kind, id = String(fd.get("id"));
  const note = String(fd.get("note") ?? "").trim();
  if (!note) redirect(`/admin/check/${kind}/${id}?error=${encodeURIComponent("Please write a short note for the author.")}`);
  const db = createAdminClient();
  if (kind === "edit") {
    const { data: e } = await db.from("content_edits").update({ status: "sent_back", review_note: note, reviewer_id: me.id }).eq("id", id).eq("status", "waiting_for_checking").select("payload").maybeSingle();
    for (const file of [e?.payload.r2_key, e?.payload.new_image_key, e?.payload.new_explanation_image_key]) if (file && r2Configured()) await r2Delete(file); // the uploads of a change that is not used
  }
  else if (kind in TABLE) await db.from(TABLE[kind]).update({ status: "draft", review_note: note }).eq("id", id).eq("status", "waiting_for_checking");
  await audit(me.id, "review.sent_back", kind, id, { note });
  redirect("/admin/check?sentback=1");
}

/** Batch approve: only after the reviewer opened enough items of the batch (no blind bulk publish). */
export async function approveBatch(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const batch = String(fd.get("batch"));
  const db = createAdminClient();
  const { data: items } = await db.from("mcqs").select("id, author_id").eq("import_batch_id", batch).eq("status", "waiting_for_checking");
  if (!items?.length) redirect("/admin/check");
  const need = mustOpen(items.length), seen = (await openedBy(me.id, items.map((i) => i.id))).size;
  if (seen < need) redirect(`/admin/check?error=${encodeURIComponent(`Open at least ${need} questions from this batch first (you opened ${seen}).`)}`);
  let skipped = 0;
  for (const it of items) {
    if (it.author_id === me.id && me.role !== "superadmin") { skipped++; continue; }
    const { error } = await db.from("mcqs").update({ status: "published", reviewer_id: me.id }).eq("id", it.id);
    if (error) skipped++;
  }
  redirect(`/admin/check?published=1${skipped ? `&skipped=${skipped}` : ""}`);
}

/** Everything that stood in the list when the button was pressed, in one go: imported batches, single items and changes.
 *  What arrived since is not published unseen. A tenth of them, at least 3, must have been opened first. */
export async function publishAll(fd: FormData) {
  const me = await requireAdmin(["reviewer", "superadmin"]), db = createAdminClient();
  const asked = fd.getAll("item").map((x) => String(x).split(":")).filter(([k, id]) => Object.hasOwn(TABLE, k) && /^[0-9a-f-]{36}$/.test(id ?? ""));
  const go: [Kind, string][] = [];
  for (const kind of Object.keys(TABLE) as Kind[]) { // changes last: they may belong to what goes first
    const ids = asked.filter(([k]) => k === kind).map(([, id]) => id), rows: { id: string; author_id: string | null; created_at: string }[] = [];
    for (let i = 0; i < ids.length; i += 150) rows.push(...((await db.from(TABLE[kind]).select("id, author_id, created_at").in("id", ids.slice(i, i + 150)).eq("status", "waiting_for_checking")).data ?? []));
    go.push(...rows.filter((r) => me.role === "superadmin" || r.author_id !== me.id).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r): [Kind, string] => [kind, r.id])); // oldest first: question numbers follow the document
  }
  if (!go.length) redirect("/admin/check");
  const need = mustOpen(go.length), seen = (await openedBy(me.id, go.map(([, id]) => id))).size;
  if (seen < need) redirect(`/admin/check?error=${encodeURIComponent(`Open at least ${need} of the waiting items first (you opened ${seen}).`)}`);
  let done = 0, why = "";
  for (const [kind, id] of go) { const err = await publish(kind, id, me.id); if (err) why ||= err; else done++; }
  await audit(me.id, "review.published_all", "content", "", { published: done, not: go.length - done });
  revalidatePath("/admin/check");
  redirect(`/admin/check?all=${done}${done < go.length ? `&not=${go.length - done}&why=${encodeURIComponent(why)}` : ""}`);
}

import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Delete, r2OlderThan } from "@/lib/r2";
import { PARTS } from "@/lib/admin/parts";
import { purgeFile, purgeMcq } from "@/lib/admin/purge";
import { layNotes } from "@/lib/admin/publish";
import { embedMissing, indexMissing } from "@/lib/ai/chunks";
import { addDays, pktDate } from "@/lib/time";

export type CleanupReport = { purgedNotes: number; purgedMcqs: number; screenshots: number; aiIndexed: number; aiEmbedded: number; notesLaidOut: number; remindersDue: number; failures: string[] };

/**
 * Scheduled, idempotent clean-up: removed items past their grace period (R2 file + text + AI chunks),
 * expired payment screenshots (record is kept forever), old operational logs. Failures are logged
 * to ops_log and shown on Admin Home — never silent.
 */
export async function runCleanup(): Promise<CleanupReport> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const rep: CleanupReport = { purgedNotes: 0, purgedMcqs: 0, screenshots: 0, aiIndexed: 0, aiEmbedded: 0, notesLaidOut: 0, remindersDue: 0, failures: [] };
  if (!r2Configured()) {
    rep.failures.push("File storage (R2) is not set up, nothing could be cleaned.");
  } else {
    const { data: notes } = await db.from("notes").select("id").eq("status", "removed").is("purged_at", null).lte("purge_after", now).limit(200);
    for (const r of notes ?? []) { try { if (await purgeFile(r.id)) rep.purgedNotes++; } catch (e) { rep.failures.push(`note ${r.id}: ${(e as Error).message}`); } }
    const { data: mcqs } = await db.from("mcqs").select("id").eq("status", "removed").is("purged_at", null).lte("purge_after", now).limit(200);
    for (const m of mcqs ?? []) {
      try { if (await purgeMcq(m.id)) rep.purgedMcqs++; } catch (e) { rep.failures.push(`mcq ${m.id}: ${(e as Error).message}`); }
    }
    // Flashcards removed 7 days ago (the same grace as notes): picture and row go; students' review rows go with the card.
    const { data: cards } = await db.from("flashcards").select("id, image_r2_key").eq("status", "removed").lte("removed_at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(200);
    for (const c of cards ?? []) {
      try { if (c.image_r2_key) await r2Delete(c.image_r2_key); await db.from("flashcards").delete().eq("id", c.id); } catch (e) { rep.failures.push(`card ${c.id}: ${(e as Error).message}`); }
    }
    // Parts of big uploads: the form that named them has long been saved.
    try { for (const key of await r2OlderThan(PARTS, new Date(Date.now() - 864e5))) await r2Delete(key); } catch (e) { rep.failures.push(`upload parts: ${(e as Error).message}`); }
    try { rep.notesLaidOut = await layNotes(); } catch (e) { rep.failures.push(`page layout: ${(e as Error).message}`); }
    // Payment screenshots: object + key removed after retention; the payment row stays permanently.
    const { data: shots } = await db.from("payments").select("id, screenshot_r2_key").not("screenshot_r2_key", "is", null).lte("screenshot_purge_after", now).limit(200);
    for (const p of shots ?? []) {
      try {
        await r2Delete(p.screenshot_r2_key!);
        await db.from("payments").update({ screenshot_r2_key: null, screenshot_purged_at: now }).eq("id", p.id);
        rep.screenshots++;
      } catch (e) { rep.failures.push(`payment screenshot ${p.id}: ${(e as Error).message}`); }
    }
  }
  // A PDF that never arrived in full (the tab was closed), or whose reading was cut off: said in words, so the author chooses it again.
  const old = new Date(Date.now() - 6 * 3_600_000).toISOString(), LOST = "The PDF did not arrive in full. Please choose it again.";
  await db.from("notes").update({ text_status: "ready", text_error: LOST }).eq("text_status", "preparing").not("extracted_text", "is", null).lt("updated_at", old);
  await db.from("notes").update({ text_status: "failed", text_error: LOST }).eq("text_status", "preparing").lt("updated_at", old);
  await db.from("content_edits").update({ status: "sent_back", review_note: LOST }).eq("target_kind", "note").eq("status", "waiting_for_checking").not("payload->>file", "is", null).lt("created_at", old);
  // Yearly expiry reminders at 30/7/1 days (Pakistan dates). Students see the in-app renewal banner; email sending is
  // deferred until after the build (SMTP_* unset), so the due list is only counted here for Admin Home / ops_log.
  for (const d of [30, 7, 1]) {
    const day = addDays(pktDate(), d);
    const { count } = await db.from("subscriptions").select("id", { count: "exact", head: true }).eq("plan", "yearly").eq("status", "active")
      .gte("ends_at", `${day}T00:00:00+05:00`).lt("ends_at", `${addDays(day, 1)}T00:00:00+05:00`);
    rep.remindersDue += count ?? 0;
  }
  try { rep.aiIndexed = await indexMissing(); } catch (e) { rep.failures.push(`AI index: ${(e as Error).message}`); } // self-heal AI passages
  try { rep.aiEmbedded = await embedMissing(); } catch (e) { rep.failures.push(`AI embeddings: ${(e as Error).message}`); } // passages indexed before EMBEDDINGS_* was set
  await db.from("ops_log").delete().lt("created_at", new Date(Date.now() - 30 * 864e5).toISOString()); // prune operational logs only
  await db.from("devices").delete().lt("revoked_at", new Date(Date.now() - 90 * 864e5).toISOString()); // signed-out devices after 90 days
  await db.from("rate_hits").delete().lt("window_start", new Date(Date.now() - 864e5).toISOString()); // rate-limit windows older than a day
  await db.from("ops_log").insert({ kind: "cleanup", ok: rep.failures.length === 0, detail: { ...rep } });
  return rep;
}

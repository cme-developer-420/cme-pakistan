"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSheet, validateRows, type ImportRow } from "@/lib/admin/import";
import { audit } from "@/lib/audit";

export type PreviewState = { error?: string; rows?: ImportRow[]; filename?: string; sheetJson?: string; imported?: number; skipped?: number };

export async function previewImport(_: PreviewState, fd: FormData): Promise<PreviewState> {
  await requireAdmin(["author", "superadmin"]);
  const f = fd.get("file");
  if (!(f instanceof File) || f.size === 0) return { error: "Please choose a file." };
  try {
    const sheet = await readSheet(f);
    if (sheet.length > 2001) return { error: "Please import at most 2,000 questions at a time." };
    return { rows: await validateRows(sheet), filename: f.name, sheetJson: JSON.stringify(sheet) };
  } catch (e) { return { error: e instanceof Error ? e.message : "Could not read the file." }; }
}

/** Re-validates everything on the server, then sends ONLY clean rows to Check & Publish (never published). */
export async function commitImport(_: PreviewState, fd: FormData): Promise<PreviewState> {
  const me = await requireAdmin(["author", "superadmin"]);
  let sheet: string[][];
  try { sheet = JSON.parse(String(fd.get("sheet"))); if (!Array.isArray(sheet) || sheet.length > 2001) throw 0; } catch { return { error: "Please upload the file again." }; }
  let rows: ImportRow[];
  try { rows = await validateRows(sheet); } catch (e) { return { error: e instanceof Error ? e.message : "Invalid file." }; }
  const good = rows.filter((r) => r.problems.length === 0 && r.topicId);
  if (!good.length) return { error: "No clean rows to import." };
  const db = createAdminClient();
  const { data: batch } = await db.from("import_batches").insert({ uploader_id: me.id, filename: String(fd.get("filename") ?? "").slice(0, 200), row_count: good.length }).select("id").single();
  let imported = 0;
  for (const r of good) {
    const { data: m, error } = await db.from("mcqs").insert({
      topic_id: r.topicId, stem: r.stem, difficulty: r.difficulty, source_tag: r.sourceTag, key_point: r.keyPoint, author_id: me.id, status: "draft", import_batch_id: batch?.id,
    }).select("id").single();
    if (error || !m) continue;
    const { error: e2 } = await db.from("mcq_options").insert(r.options.map((o, i) => ({ ...o, mcq_id: m.id, position: i })));
    if (e2) await db.from("mcqs").delete().eq("id", m.id); else imported++;
  }
  if (imported) await db.from("mcqs").update({ status: "waiting_for_checking" }).eq("import_batch_id", batch?.id);
  await audit(me.id, "mcq.bulk_imported", "import_batches", batch?.id ?? "", { imported, skipped: rows.length - imported });
  return { imported, skipped: rows.length - imported };
}

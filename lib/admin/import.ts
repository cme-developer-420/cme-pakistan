import { createHash } from "node:crypto";
import readXlsx from "read-excel-file/node";
import { createAdminClient } from "@/lib/supabase/admin";
import { topicOptions } from "@/lib/admin/hierarchy";

export type ImportRow = {
  line: number; topicId: string | null; topicText: string; stem: string; difficulty: string | null; sourceTag: string | null; keyPoint: string | null;
  options: { label: string; text: string; explanation: string; is_correct: boolean }[];
  problems: string[];
};

const LABELS = ["a", "b", "c", "d", "e"];
export const stemHash = (s: string) => createHash("md5").update(s.trim().replace(/\s+/g, " ").toLowerCase()).digest("hex");

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export async function readSheet(file: File): Promise<string[][]> {
  if (file.size > 5 * 1024 * 1024) throw new Error("The file is too large (limit 5 MB).");
  const buf = Buffer.from(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) return (await readXlsx(buf))[0].data.map((r) => r.map((c) => (c == null ? "" : String(c))));
  if (/\.csv$/i.test(file.name)) return parseCsv(buf.toString("utf8").replace(/^\uFEFF/, ""));
  throw new Error("Please upload an Excel (.xlsx) or CSV file.");
}

/** Validates rows against the database. Used for BOTH the preview and the final import. */
export async function validateRows(sheet: string[][]): Promise<ImportRow[]> {
  if (sheet.length < 2) throw new Error("The file has no question rows.");
  const head = sheet[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const col = (r: string[], name: string) => (r[head.indexOf(name)] ?? "").trim();
  for (const need of ["topic", "question", "correct"]) if (!head.includes(need)) throw new Error(`Missing column “${need}”. Needed: topic, question, option_a…option_d (option_e optional), correct, explanation_a…explanation_d.`);
  const topics = await topicOptions();
  const byLabel = new Map(topics.map((t) => [t.label.toLowerCase(), t.id]));
  const byTitle = new Map<string, string[]>();
  for (const t of topics) { const k = t.label.split(" › ").pop()!.toLowerCase(); byTitle.set(k, [...(byTitle.get(k) ?? []), t.id]); }
  const db = createAdminClient();
  const { data: existing } = await db.from("mcqs").select("topic_id, stem_hash").neq("status", "removed").limit(100000);
  const seen = new Set((existing ?? []).map((e) => `${e.topic_id}:${e.stem_hash}`));

  return sheet.slice(1).map((r, i) => {
    const problems: string[] = [];
    const topicText = col(r, "topic");
    let topicId = byLabel.get(topicText.toLowerCase()) ?? null;
    if (!topicId) { const m = byTitle.get(topicText.toLowerCase()); if (m?.length === 1) topicId = m[0]; else if (m && m.length > 1) problems.push("Topic name matches more than one topic — use the full path"); }
    if (!topicId && !problems.length) problems.push(topicText ? "Topic not found" : "Missing topic");
    const stem = col(r, "question");
    if (!stem) problems.push("Missing question");
    const correct = col(r, "correct").toLowerCase();
    const options = LABELS.map((l) => ({ label: l.toUpperCase(), text: col(r, `option_${l}`), explanation: col(r, `explanation_${l}`), is_correct: l === correct }))
      .filter((o) => o.text);
    if (options.length < 4) problems.push("Needs options A to D");
    if (!options.some((o) => o.is_correct)) problems.push("Correct answer not marked");
    if (options.some((o) => !o.explanation)) problems.push("Missing explanation");
    const keyPoint = col(r, "key_point") || null;
    if (keyPoint && keyPoint.length > 500) problems.push("Key point is longer than 500 characters");
    if (topicId && stem) {
      const key = `${topicId}:${stemHash(stem)}`;
      if (seen.has(key)) problems.push("Duplicate question"); else seen.add(key);
    }
    return { line: i + 2, topicId, topicText, stem, difficulty: col(r, "difficulty") || null, sourceTag: col(r, "source") || null, keyPoint, options, problems };
  });
}

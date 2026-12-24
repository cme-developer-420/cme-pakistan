import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { requireAdmin } from "@/lib/auth/admin";

/** The Word template with one filled example. The file is made by scripts/make-mcq-template.py. */
export async function GET() {
  await requireAdmin(["author", "superadmin"]);
  const file = await readFile(join(process.cwd(), "lib/admin/mcq-template.docx"));
  return new Response(new Uint8Array(file), { headers: { "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "content-disposition": 'attachment; filename="CME-MCQ-template.docx"', "cache-control": "private, no-store" } });
}

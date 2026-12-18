import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { ImportForm } from "./ImportForm";

export default async function ImportPage() {
  await requireAdmin(["author", "superadmin"]);
  return (<><p><Link href="/admin/content/mcqs">← All questions</Link></p><h2 style={{ fontSize: 22, marginBottom: 12 }}>Import questions from Excel / CSV</h2><ImportForm /></>);
}

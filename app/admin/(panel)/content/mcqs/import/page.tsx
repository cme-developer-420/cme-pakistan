import { Icon } from "@/components/Icon";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { ImportForm } from "./ImportForm";

export default async function ImportPage() {
  await requireAdmin(["author", "superadmin"]);
  return (<><Link href="/admin/content/mcqs" className="back-link"><Icon name="back" size={16} /> All questions</Link><h2 style={{ fontSize: 22, marginBottom: 12 }}>Import questions from Excel / CSV</h2><ImportForm /></>);
}

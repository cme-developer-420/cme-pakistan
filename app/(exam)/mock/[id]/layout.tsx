import { notFound } from "next/navigation";
import { StudentFrame } from "@/components/StudentFrame";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

/** Ownership check BEFORE the loading skeleton streams: someone else's mock is a real HTTP 404. No AI Tutor while the exam runs. */
export default async function MockLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  const { data } = await createAdminClient().from("mock_sessions").select("id,submitted_at").eq("id", id).eq("student_id", v.id).maybeSingle();
  if (!data) notFound();
  return <StudentFrame ai={!!data.submitted_at}>{children}</StudentFrame>;
}

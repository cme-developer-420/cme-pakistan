import { requireStudent } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Focus layout for Tutor / Practice / Mock: no sidebar, no floating robot. */
export default async function ExamLayout({ children }: { children: React.ReactNode }) {
  await requireStudent();
  return <div className="exam-shell">{children}</div>;
}

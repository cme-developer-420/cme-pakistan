import { requireStudent } from "@/lib/auth/session";
import { PLAN_CONFIG } from "@/lib/plans";
import { getReminders } from "@/lib/student/reminders";
import { StudentShell } from "./StudentShell";

/** The student frame with this student's name, plan and reminders. `ai={false}` in Practice and Mock. */
export async function StudentFrame({ children, ai }: { children: React.ReactNode; ai?: boolean }) {
  const viewer = await requireStudent(), { list } = await getReminders();
  return <StudentShell name={viewer.name} planLabel={PLAN_CONFIG[viewer.plan].label} plan={viewer.plan} reminders={list} ai={ai}>{children}</StudentShell>;
}

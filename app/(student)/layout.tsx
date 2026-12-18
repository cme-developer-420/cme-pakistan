import { StudentShell } from "@/components/StudentShell";
import { requireViewer } from "@/lib/auth/session";
import { PLAN_CONFIG } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return (
    <StudentShell name={viewer.name} year={viewer.year} planLabel={PLAN_CONFIG[viewer.plan].label} plan={viewer.plan}>
      {children}
    </StudentShell>
  );
}

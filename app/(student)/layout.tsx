import { StudentShell } from "@/components/StudentShell";
import { requireStudent } from "@/lib/auth/session";
import { PLAN_CONFIG } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { nowMs } from "@/lib/time";

/** In-app renewal reminder window (days before the paid plan ends). Yearly 30 (reminders at 30/7/1 days); Monthly 7 — default, to-confirm. */
const REMIND_DAYS = { monthly: 7, yearly: 30 } as const;

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireStudent();
  let endsAt: string | null = null;
  if (viewer.plan !== "free") {
    const sb = await createClient();
    const { data } = await sb.from("subscriptions").select("ends_at").eq("status", "active").eq("plan", viewer.plan).gt("ends_at", new Date(nowMs()).toISOString()).order("ends_at", { ascending: false }).limit(1).maybeSingle();
    const days = data ? Math.ceil((new Date(data.ends_at).getTime() - nowMs()) / 864e5) : null;
    if (days !== null && days <= REMIND_DAYS[viewer.plan]) endsAt = data!.ends_at;
  }
  return (
    <StudentShell name={viewer.name} year={viewer.year} planLabel={PLAN_CONFIG[viewer.plan].label} plan={viewer.plan} endsAt={endsAt}>
      {children}
    </StudentShell>
  );
}

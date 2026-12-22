import { cache } from "react";
import type { IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { PLAN_CONFIG, type Plan } from "@/lib/plans";
import { dueCount } from "@/lib/student/cards";
import { createClient } from "@/lib/supabase/server";
import { nowMs, pktDay } from "@/lib/time";

export type Reminder = { icon: IconName; text: string; when?: string; href: string };

/** In-app renewal reminder window (days before the paid plan ends). Yearly 30 (reminders at 30/7/1 days); Monthly 7, default, to-confirm. */
const REMIND_DAYS = { monthly: 7, yearly: 30 } as const;

/** Only things that are true now: an open mock, a payment being checked, cards that are due, a plan about to end. */
export const getReminders = cache(async (): Promise<{ list: Reminder[]; planEnds: string | null; due: number }> => {
  const [v, sb] = await Promise.all([requireViewer(), createClient()]);
  const [mock, pay, sub, due] = await Promise.all([
    v.plan === "free" ? { data: null } : sb.from("mock_sessions").select("id, deadline_at").eq("student_id", v.id).is("submitted_at", null).gt("deadline_at", new Date(nowMs()).toISOString()).limit(1).maybeSingle(),
    sb.from("payments").select("plan, status, created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    v.plan === "free" ? { data: null } : sb.from("subscriptions").select("ends_at").eq("status", "active").eq("plan", v.plan).gt("ends_at", new Date(nowMs()).toISOString()).order("ends_at", { ascending: false }).limit(1).maybeSingle(),
    v.plan === "free" ? 0 : dueCount(v.id),
  ]);
  const list: Reminder[] = [], planEnds = sub.data?.ends_at ?? null;
  const days = planEnds ? Math.ceil((new Date(planEnds).getTime() - nowMs()) / 864e5) : null;
  if (mock.data) list.push({ icon: "timer", text: "A mock exam is still running", when: "Its timer does not stop", href: `/mock/${mock.data.id}` });
  if (pay.data?.status === "pending") list.push({ icon: "card", text: `Your ${PLAN_CONFIG[pay.data.plan as Plan].label} payment is being checked`, when: `Sent ${pktDay(pay.data.created_at)}`, href: "/plans" });
  if (pay.data?.status === "rejected") list.push({ icon: "alert", text: "Your last payment could not be verified", when: "See the reason", href: "/plans" });
  if (due > 0) list.push({ icon: "cards", text: `${due} ${due === 1 ? "flashcard is" : "flashcards are"} due`, when: "Today", href: "/flashcards/study" });
  if (days !== null && days <= REMIND_DAYS[v.plan as "monthly" | "yearly"]) list.push({ icon: "crown", text: `Your ${PLAN_CONFIG[v.plan].label} plan ends soon`, when: pktDay(planEnds!), href: `/plans/pay?plan=${v.plan}` });
  return { list, planEnds, due };
});

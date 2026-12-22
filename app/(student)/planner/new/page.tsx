import { redirect } from "next/navigation";
import { Crumbs } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ConfirmButton } from "@/components/ConfirmButton";
import { requireViewer } from "@/lib/auth/session";
import { daysBetween } from "@/lib/student/plan-days";
import { getPlan } from "@/lib/student/planner";
import { removePlan } from "@/lib/student/planner-actions";
import { pktDate } from "@/lib/time";
import { PlanForm } from "../PlanForm";
import { planTree } from "../tree";

export default async function NewPlan() {
  const v = await requireViewer(); if (v.plan === "free") redirect("/planner");
  const [plan, tree] = await Promise.all([getPlan(), planTree()]), today = pktDate(), known = new Set(tree.topics.map((t) => t.id));
  return (
    <><Crumbs items={[["Planner", "/planner"], [plan ? "Edit plan" : "New plan"]]} />
      <div className="page-title-row"><span className="mini big navy"><Icon name="calendar" size={28} /></span><div><h1>Study planner</h1><p>{plan ? "Changing the plan starts it again from today." : "A day-by-day plan for the topics you choose."}</p></div>
        {plan && <form action={removePlan}><ConfirmButton message="Remove this study plan? Your progress in the topics is kept." className="btn-ghost">Remove plan</ConfirmButton></form>}</div>
      <PlanForm tree={tree} today={today} initial={plan ? { label: plan.label, topics: plan.items.map((i) => i.topic_id).filter((t) => known.has(t)), days: Math.max(1, daysBetween(today, plan.ends_on).length), type: plan.day_type, off: plan.off_dates } : { label: "My study plan", topics: [], days: 30, type: "mixed", off: [] }} /></>);
}

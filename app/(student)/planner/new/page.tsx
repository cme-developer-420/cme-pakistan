import { Crumbs, PageHead } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { daysBetween } from "@/lib/student/plan-days";
import { getPlan } from "@/lib/student/planner";
import { removePlan } from "@/lib/student/planner-actions";
import { pktDate } from "@/lib/time";
import { PlanForm } from "../PlanForm";
import { planTree } from "../tree";

export default async function NewPlan() {
  const [plan, tree] = await Promise.all([getPlan(), planTree()]), today = pktDate(), known = new Set(tree.topics.map((t) => t.id));
  return (
    <><Crumbs items={[["Planner", "/planner"]]} />
      <PageHead icon="calendar" title={plan ? "Edit plan" : "New plan"} text={plan ? "Changing the plan starts it again from today." : "A day-by-day plan for the topics you choose."}>
        {plan && <form action={removePlan}><ConfirmButton ask={{ title: "Remove this study plan?", text: "The days and their topics go. Your progress in the topics is kept.", yes: "Remove plan", danger: true }} className="btn-danger">Remove plan</ConfirmButton></form>}</PageHead>
      <PlanForm tree={tree} today={today} initial={plan ? { label: plan.label, topics: plan.items.map((i) => i.topic_id).filter((t) => known.has(t)), days: Math.max(1, daysBetween(today, plan.ends_on).length), type: plan.day_type, off: plan.off_dates } : { label: "My study plan", topics: [], days: 30, type: "mixed", off: [] }} /></>);
}

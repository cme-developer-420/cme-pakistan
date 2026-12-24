import { redirect } from "next/navigation";
import { Crumbs, Ring, subjectStyle } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { nextCard, type StudyScope } from "@/lib/student/card-actions";
import { cardCounts, myReviews, tally, topicsOf } from "@/lib/student/cards";
import { PLAN_CONFIG } from "@/lib/plans";
import { getCatalog } from "@/lib/student/catalog";
import { scopeOf, type ScopeParams } from "@/lib/student/scope";
import { pktDate } from "@/lib/time";
import { Study } from "./Study";

export default async function StudyPage({ searchParams }: { searchParams: Promise<ScopeParams & { set?: string }> }) {
  const [sp, v] = await Promise.all([searchParams, requireViewer(), getCatalog()]);
  if (v.plan === "free") redirect("/plans");
  const [cat, counts, reviews] = await Promise.all([getCatalog(), cardCounts(), myReviews(v.id)]);
  const { block, mod, subject, topic } = scopeOf(cat, sp), set = sp.set === "due" || sp.set === "marked" ? sp.set : undefined;
  const scope: StudyScope = { ...(topic ? { topic: topic.id } : subject ? { subject: subject.id } : mod ? { module: mod.id } : block ? { block: block.id } : {}), set };
  const x = tally(counts, reviews, topicsOf(cat, scope)), started = reviews.filter((r) => r.first_on === pktDate()).length, left = Math.max(0, PLAN_CONFIG[v.plan].newCardsDaily - started);
  const marked = reviews.filter((r) => r.marked), queue = set === "due" ? x.due : set === "marked" ? marked.length : x.due + Math.min(left, x.fresh);
  const first = await nextCard(scope), st = subject && subjectStyle(subject.title);
  const title = set === "marked" ? "Marked cards" : topic?.title ?? subject?.title ?? mod?.title ?? block?.title ?? "All due cards";
  const back = subject ? `/flashcards?subject=${subject.id}` : mod ? `/flashcards?module=${mod.id}` : block ? `/flashcards?block=${block.id}` : `/flashcards${set ? `?show=${set}` : ""}`;
  return (
    <><Crumbs items={[["Flashcards", "/flashcards"], ...(block && mod ? [[block.title, `/flashcards?block=${block.id}`] as [string, string]] : []), ...(mod && subject ? [[mod.title, `/flashcards?module=${mod.id}`] as [string, string]] : []), ...(subject && topic ? [[subject.title, `/flashcards?subject=${subject.id}`] as [string, string]] : [])]} />
      <section className="card study-strip" aria-label="This set"><span className="mini big" style={st ? { background: st.tint, color: st.color } : undefined}><Icon name={st?.icon ?? "cards"} size={26} /></span><div className="grow"><h1>{title}</h1><p>{[block?.title, mod?.title, subject?.title].filter(Boolean).join(", ") || "From every block"}</p></div>
        <dl><div><dd>{x.cards}</dd><dt>Total cards</dt></div><div><dd>{x.due}</dd><dt>Due today</dt></div></dl><Ring size={64} total={x.cards} parts={[[x.seen, "var(--done)"]]} big={<Icon name="check" size={18} />} /><small>{`${x.seen} of ${x.cards} studied`}</small></section>
      <Study scope={scope} first={first.card} total={Math.max(queue, first.card ? 1 : 0)} back={back} newLeft={x.fresh > 0 && set !== "due" && left === 0} /></>);
}

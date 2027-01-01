import { notFound, redirect } from "next/navigation";
import { Crumbs, Empty, subjectStyle } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";
import { reviewCard } from "@/lib/student/card-actions";
import { getCatalog } from "@/lib/student/catalog";
import { scopeOf, type ScopeParams } from "@/lib/student/scope";
import { Browse } from "./Browse";

export default async function ReviewAllPage({ searchParams }: { searchParams: Promise<ScopeParams> }) {
  const [sp, v] = await Promise.all([searchParams, requireViewer(), getCatalog()]);
  if (v.plan === "free") redirect("/plans");
  const { block, mod, subject, topic } = scopeOf(await getCatalog(), { topic: sp.topic });
  if (!topic || !subject || !mod || !block) notFound();
  const { card, total } = await reviewCard(topic.id, 0), st = subjectStyle(subject.title), back = `/flashcards?subject=${subject.id}`;
  return (
    <><Crumbs items={[["Flashcards", "/flashcards"], [block.title, `/flashcards?block=${block.id}`], [mod.title, `/flashcards?module=${mod.id}`], [subject.title, back]]} />
      {card ? <Browse preview={v.preview !== undefined} key={topic.id} topic={topic.id} first={card} total={total} back={back}
        head={<><span className="mini big" style={{ background: st.tint, color: st.color }}><Icon name={st.icon} size={26} /></span><div className="grow"><h1>{topic.title}</h1><p>{[block.title, mod.title, subject.title].join(", ")}</p></div></>} />
        : <Empty icon="cards" title={topic.title} href={back} action="Back to the card sets">No cards are published for this topic.</Empty>}</>);
}

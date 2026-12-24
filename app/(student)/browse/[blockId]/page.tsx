import Link from "@/components/Link";
import { notFound, redirect } from "next/navigation";
import { Fragment } from "react";
import { Icon } from "@/components/Icon";
import { Banner, Count, Crumbs, MINORS_HINT, MinorsNote, PicCard, StatePill, subjectStyle, Tag, Thumb } from "@/components/ui";
import { countLine, getCatalog, getOpenTopics, plural } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { doneLine, idsIn, summary } from "@/lib/student/scope";

/** Curriculum, one module: its six subjects, then the topics of one subject. Topics open the topic page. A block on its own is chosen on the Curriculum page. */
export default async function BlockPage({ params, searchParams }: { params: Promise<{ blockId: string }>; searchParams: Promise<{ module?: string; subject?: string }> }) {
  const { blockId } = await params, sp = await searchParams;
  const [cat, rows, open] = await Promise.all([getCatalog(), getProgressRows(), getOpenTopics()]);
  const block = cat.blocks.find((b) => b.id === blockId), mod = cat.modules.find((m) => m.block_id === blockId && m.id === sp.module);
  if (!block) notFound();
  if (!mod) redirect(`/browse?block=${blockId}`);
  const subject = cat.subjects.find((s) => s.module_id === mod.id && s.id === sp.subject), at = `/browse/${blockId}?module=${mod.id}`;
  const up: [string, string][] = [["Curriculum", "/browse"], [block.title, `/browse?block=${block.id}`]];

  if (!subject) {
    const subjects = cat.subjects.filter((s) => s.module_id === mod.id), all = summary(cat, rows, idsIn(cat, { module: mod.id }));
    return (
      <Fragment key={mod.id}><Crumbs items={up} />
        <Banner title={mod.title} of={mod.title} text={[plural(subjects.length, "subject"), plural(all.topics, "topic")].join(", ")} prog={[all.pct, doneLine(all)]} />
        <div className="pics">{subjects.map((s) => { const x = summary(cat, rows, idsIn(cat, { subject: s.id })); return (
          <PicCard key={s.id} href={`${at}&subject=${s.id}`} of={s.title} title={s.title} go="Open subject" tint={subjectStyle(s.title).tint} prog={[x.pct, doneLine(x)]}
            tags={<><Tag icon="list">{plural(x.topics, "topic")}</Tag><Count icon="checkfile" n={x.mcqs} one="MCQ" /><Count icon="file" n={x.notes} one="note" /></>} />); })}</div>
        <MinorsNote /></Fragment>);
  }
  const topics = cat.topics.filter((t) => t.subject_id === subject.id), x = summary(cat, rows, topics.map((t) => t.id));
  return (
    <Fragment key={subject.id}><Crumbs items={[...up, [mod.title, at]]} />
      <Banner title={subject.title} of={subject.title} text={subject.title === "Minors" ? `${MINORS_HINT}.` : "Open a topic for its notes and MCQs."} prog={[x.pct, doneLine(x)]} />
      {topics.length === 0 ? <p className="none boxed">{`No topics are published in ${subject.title} for ${mod.title}.`}</p>
        : <div className="topic-rows">{topics.map((t) => (
          <Link key={t.id} href={`/topic/${t.id}`} className="topic-row"><Thumb of={subject.title} /><span className="grow"><b>{t.title}</b><small>{countLine(cat.countOf(t.id))}</small></span>
            <StatePill state={topicState(cat, rows, t.id)} />{open && !open.has(t.id) && <span className="tag locked"><Icon name="lock" size={15} />Paid plans</span>}<i className="go"><Icon name="arrow" size={18} /></i></Link>))}</div>}
    </Fragment>);
}

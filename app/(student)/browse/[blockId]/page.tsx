import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Plate } from "@/components/Plate";
import { Banner, Bar, Count, Crumbs, MINORS_HINT, PicCard, StatePill, subjectStyle } from "@/components/ui";
import { countLine, getCatalog, getOpenTopics, plural } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { idsIn, modulesOf, summary } from "@/lib/student/scope";

/** Curriculum, one module: its six subjects, then the topics of one subject. Topics open the topic page. */
export default async function BlockPage({ params, searchParams }: { params: Promise<{ blockId: string }>; searchParams: Promise<{ module?: string; subject?: string }> }) {
  const { blockId } = await params, sp = await searchParams;
  const [cat, rows, open] = await Promise.all([getCatalog(), getProgressRows(), getOpenTopics()]);
  const block = cat.blocks.find((b) => b.id === blockId), modules = modulesOf(cat, blockId), mod = modules.find((m) => m.id === sp.module) ?? modules[0];
  if (!block || !mod) notFound();
  const subject = cat.subjects.find((s) => s.module_id === mod.id && s.id === sp.subject), subjects = cat.subjects.filter((s) => s.module_id === mod.id);
  const at = `/browse/${blockId}?module=${mod.id}`, crumbs: [string, string?][] = [["Curriculum", "/browse"], [block.title, `/browse?block=${block.id}`], subject ? [mod.title, at] : [mod.title], ...(subject ? [[subject.title] as [string]] : [])];
  const topics = subject ? cat.topics.filter((t) => t.subject_id === subject.id) : [];
  return (
    <>
      <Crumbs items={crumbs} />
      {subject ? <Banner title={subject.title} text={subject.title === "Minors" ? `${MINORS_HINT}.` : "Open a topic for its notes and MCQs."} of={subject.title} chips={[["layers", block.title], ["layers", mod.title], ["list", plural(topics.length, "topic")]]} />
        : <Banner title={mod.title} text="Choose a subject to see its topics." of={mod.title} chips={[["layers", block.title], ["target", plural(subjects.length, "subject")]]} />}
      {!subject && modules.length > 1 && <nav className="tabs" aria-label="Modules">{modules.map((m) => <Link key={m.id} href={`/browse/${blockId}?module=${m.id}`} aria-current={m.id === mod.id ? "page" : undefined}>{m.title}</Link>)}</nav>}
      {!subject ? <div className="pics">{subjects.map((s) => { const x = summary(cat, rows, idsIn(cat, { subject: s.id })); return (
        <PicCard key={s.id} href={`${at}&subject=${s.id}`} of={s.title} title={s.title} go="Open subject" tint={subjectStyle(s.title).tint}>
          {s.title === "Minors" && <p>{MINORS_HINT}.</p>}<div className="tags"><Count icon="list" n={x.topics} one="topic" /><Count icon="checkfile" n={x.mcqs} one="MCQ" /><Count icon="file" n={x.notes} one="note" /></div>
          <div className="prog"><span>Progress</span><small>{x.done ? `${x.done} of ${x.topics} done` : "Not started"}</small><Bar pct={x.pct} /></div></PicCard>); })}</div>
        : topics.length === 0 ? <p className="none boxed">No topics are published in {subject.title} for {mod.title}.</p>
        : <div className="topic-rows">{topics.map((t) => { const st = subjectStyle(subject.title); return (
          <Link key={t.id} href={`/topic/${t.id}`} className="topic-row"><span className="thumb" style={{ background: st.tint, color: st.color }}><Plate of={subject.title} /></span><span className="grow"><b>{t.title}</b><small>{countLine(cat.countOf(t.id))}</small></span>
            <StatePill state={topicState(cat, rows, t.id)} />{open && !open.has(t.id) && <span className="tag locked"><Icon name="lock" size={15} />Paid plans</span>}<i className="go"><Icon name="arrow" size={18} /></i></Link>); })}</div>}
    </>
  );
}

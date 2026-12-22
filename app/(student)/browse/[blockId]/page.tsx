import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { PlateFigure } from "@/components/Plate";
import { SubjectList } from "@/components/SubjectList";
import { MINORS_HINT, StatePill } from "@/components/ui";
import { countLine, getCatalog, getOpenTopics, plural } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";

/** What every topic holds: shown for a subject whose topics are not published yet. */
const PARTS = [
  ["book", "Lecture notes", "One set for each topic, read on the site"],
  ["library", "Textbook notes", "Only the pages that belong to the topic"],
  ["list", "MCQs", "Every option explained, right and wrong"],
  ["check", "Completion", "A topic is done when its notes and MCQs are both done"],
] as const;

export default async function BlockPage({ params, searchParams }: { params: Promise<{ blockId: string }>; searchParams: Promise<{ module?: string; subject?: string }> }) {
  const { blockId } = await params; const sp = await searchParams;
  const [cat, rows, open] = await Promise.all([getCatalog(), getProgressRows(), getOpenTopics()]);
  const block = cat.blocks.find((b) => b.id === blockId);
  if (!block) notFound();
  const modules = cat.modules.filter((m) => m.block_id === blockId);
  const mod = modules.find((m) => m.id === sp.module) ?? modules[0];
  if (!mod) notFound();
  const subject = cat.subjects.find((s) => s.module_id === mod.id && s.id === sp.subject);
  const topics = subject ? cat.topics.filter((t) => t.subject_id === subject.id) : [];
  const all = cat.topics.filter((t) => cat.subjects.some((s) => s.id === t.subject_id && s.module_id === mod.id));
  const n = (subject ? topics : all).length;
  const done = (subject ? topics : all).filter((t) => topicState(cat, rows, t.id) === "done").length;
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/browse">Curriculum</Link><Icon name="chev" size={13} />{subject ? <><Link href={`/browse/${blockId}?module=${mod.id}`}>{block.title}, {mod.title}</Link><Icon name="chev" size={13} /><b>{subject.title}</b></> : <b>{block.title}</b>}</nav>
      <section className="hero slim" aria-label={subject?.title ?? mod.title}>
        <PlateFigure of={subject?.title ?? mod.title} />
        <small>{subject ? `${block.title}, ${mod.title}` : block.title}</small>
        <h1>{subject?.title ?? mod.title}</h1>
        <p>{n ? [plural(n, "topic"), done > 0 && `${done} done`].filter(Boolean).join(", ") : subject?.title === "Minors" ? `${MINORS_HINT}.` : subject ? "Each topic opens here the day it is published." : "Six subjects. Topics open here as they are published."}</p>
      </section>
      {!subject && modules.length > 1 && (
        <nav className="tabs" aria-label="Modules">
          {modules.map((m) => <Link key={m.id} href={`/browse/${blockId}?module=${m.id}`} aria-current={m.id === mod.id ? "page" : undefined}>{m.title}</Link>)}
        </nav>)}
      {!subject ? <SubjectList cat={cat} rows={rows} moduleId={mod.id} open={open} />
        : topics.length === 0 ? (
          <section className="contents" aria-label="What each topic holds">
            <h3>In every topic</h3>
            {PARTS.map(([icon, t, d]) => <div key={t} className="contents-row"><Icon name={icon} size={20} /><span className="grow"><b>{t}</b><small>{d}</small></span></div>)}
          </section>)
        : (
          <div className="contents">
            {topics.map((t, i) => (
              <Link key={t.id} href={`/topic/${t.id}`} className="contents-row">
                <span className="num">{i + 1}</span>
                <span className="grow"><b>{t.title}</b><small>{countLine(cat.countOf(t.id))}</small></span>
                <StatePill state={topicState(cat, rows, t.id)} />
                {open && !open.has(t.id) ? <span className="lock"><Icon name="lock" size={16} /><span className="sr-only">Part of the paid plans</span></span> : <Icon name="chev" size={17} />}
              </Link>))}
          </div>)}
    </>
  );
}

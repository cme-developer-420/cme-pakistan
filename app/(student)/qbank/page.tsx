import Link from "@/components/Link";
import { Fragment } from "react";
import { Icon } from "@/components/Icon";
import { Banner, Bar, Count, Crumbs, listWords, MINORS_HINT, MinorsNote, PageHead, PicCard, Ring, RingKey, subjectStyle, Tag, Thumb } from "@/components/ui";
import { getCatalog, getOpenTopics, plural, type Block, type Module, type Subject, type Topic } from "@/lib/student/catalog";
import { getProgressRows, getStreak } from "@/lib/student/progress";
import { idsIn, modulesOf, scopeOf, summary, type ScopeParams } from "@/lib/student/scope";

/** MCQ Bank, one drawn screen per step: blocks, modules of a block, subjects of a module, topics of a subject, topic and mode. */
export default async function QBank({ searchParams }: { searchParams: Promise<ScopeParams & { empty?: string; pick?: string; mode?: string }> }) {
  const sp = await searchParams;
  const [cat, rows, open, streak] = await Promise.all([getCatalog(), getProgressRows(), getOpenTopics(), getStreak()]);
  const { block, mod, subject, topic } = scopeOf(cat, sp);
  const canOpen = (ids: string[]) => !open || ids.some((id) => open.has(id));
  const lockTag = <span className="tag locked"><Icon name="lock" size={15} />Paid plans</span>;
  const href = { block: (b: Block) => `/qbank?block=${b.id}`, mod: (m: Module) => `/qbank?module=${m.id}`, subject: (s: Subject) => `/qbank?subject=${s.id}` };
  // The way back up: every level above the one that is open, never the open one itself.
  const levels = [["MCQ Bank", "/qbank"], ...(block ? [[block.title, href.block(block)]] : []), ...(mod ? [[mod.title, href.mod(mod)]] : []), ...(subject ? [[subject.title, href.subject(subject)]] : [])] as [string, string][];
  const up = subject && (topic || sp.pick) ? levels : levels.slice(0, -1);
  const notice = sp.empty && <p className="notice info" role="status">Those questions are not open on your plan. <Link href="/plans" className="link">See plans</Link></p>;
  const tried = (x: { tried: number; mcqs: number; mcqPct: number }): [number, string] => [x.mcqPct, x.mcqs ? `${x.tried.toLocaleString("en-US")} of ${plural(x.mcqs, "MCQ")} tried` : "No MCQs published yet"];
  const shell = (key: string, banner: React.ReactNode, children: React.ReactNode) => <Fragment key={key}><Crumbs items={up} />{banner}{notice}{children}</Fragment>;

  // ---- topic + mode ----
  if (subject && mod && block && (topic || sp.pick)) {
    const st = subjectStyle(subject.title), topics = cat.topics.filter((t) => t.subject_id === subject.id && cat.countOf(t.id).mcqs > 0), all = summary(cat, rows, topics.map((t) => t.id));
    const row = (t: Topic | null) => {
      const ids = t ? [t.id] : topics.map((x) => x.id), ok = canOpen(ids), n = t ? cat.countOf(t.id).mcqs : all.mcqs;
      return <label key={t?.id ?? "all"} className="pick"><input type="radio" name="topic" value={t?.id ?? ""} defaultChecked={topic ? topic.id === t?.id : !t} disabled={!ok} /><span className="mini" style={{ background: st.tint, color: st.color }}><Icon name={t ? st.icon : "layers"} size={20} /></span><b>{t?.title ?? `All of ${subject.title}`}</b>{ok ? <Tag icon="checkfile">{plural(n, "MCQ")}</Tag> : lockTag}</label>;
    };
    return shell(`pick ${subject.id}`,
      <Banner title={topic?.title ?? "Practise"} text="Choose what to practise, then how." of={subject.title} />,
      topics.length === 0 ? <p className="none boxed">{`No MCQs are published for ${subject.title} in ${mod.title}.`}</p> :
      <form action="/qbank/start" className="split even">
        <input type="hidden" name="subject" value={subject.id} />
        <section className="card" aria-label="Topic"><header className="card-head"><Icon name="layers" size={26} /><div><h2>Topic</h2><p>Every topic that has MCQs.</p></div></header>
          <div className="picks">{topics.length > 1 && row(null)}{topics.map(row)}</div></section>
        <section className="card" aria-label="Mode"><header className="card-head"><Icon name="target" size={26} /><div><h2>Mode</h2><p>You can use the other one next time.</p></div></header>
          <div className="picks">
            <label className="pick mode"><input type="radio" name="mode" value="practice" defaultChecked={sp.mode !== "tutor"} /><span className="mini"><Icon name="checkfile" size={22} /></span><span><b>Practice mode</b><small>No explanations, no notes and no correct answers until the end.</small></span><span className="tag">Exam-like</span></label>
            <label className="pick mode"><input type="radio" name="mode" value="tutor" defaultChecked={sp.mode === "tutor"} /><span className="mini"><Icon name="cap" size={22} /></span><span><b>Tutor mode</b><small>Every option explained after you answer, with your notes at hand.</small></span><span className="tag">Guided learning</span></label>
          </div>
          <button className="btn wide">Start practice<Icon name="arrow" size={17} /></button></section>
      </form>);
  }

  // ---- topics of a subject ----
  if (subject && mod && block) {
    const st = subjectStyle(subject.title), topics = cat.topics.filter((t) => t.subject_id === subject.id), s = summary(cat, rows, topics.map((t) => t.id));
    const next = topics.find((t) => { const x = summary(cat, rows, [t.id]); return x.mcqs > x.tried && canOpen([t.id]); });
    return shell(subject.id,
      <Banner title={subject.title} text={subject.title === "Minors" ? `${MINORS_HINT}.` : "Choose a topic to practise."} of={subject.title} />,
      <div className="split wide-left">
        <div className="topic-rows">
          {topics.length === 0 && <p className="none boxed">{`No topics are published in ${subject.title} for ${mod.title}.`}</p>}
          {topics.map((t) => { const x = summary(cat, rows, [t.id]), ok = canOpen([t.id]); return (
            <Link key={t.id} href={x.mcqs && ok ? `/qbank?topic=${t.id}` : `/topic/${t.id}`} className={`topic-row${t.id === next?.id ? " current" : ""}`}>
              <Thumb of={subject.title} /><b>{t.title}</b>
              {ok ? <Count icon="checkfile" n={x.mcqs} one="MCQ" /> : lockTag}
              <span className="row-prog"><Bar pct={x.mcqPct} /><small>{`${x.mcqPct}%`}</small></span><i className="go"><Icon name="arrow" size={18} /></i>
            </Link>); })}
        </div>
        <aside className="card" aria-label="Subject progress">
          <header className="card-head"><span className="mini round"><Icon name={st.icon} size={22} /></span><h2 className="grow">Subject progress</h2></header>
          <div className="ring-row"><Ring total={s.topics} parts={[[s.done, "var(--done)"], [s.doing, "var(--blue-mid)"]]} big={`${s.pct}%`} small="Completed" />
            <RingKey rows={[["Completed", s.done, "var(--done)"], ["In progress", s.doing, "var(--blue-mid)"], ["Not started", s.todo, "var(--track)"]]} /></div>
          <ul className="totals"><li><Icon name="layers" size={20} />Total topics<b>{s.topics}</b></li><li><Icon name="checkfile" size={20} />Total MCQs<b>{s.mcqs.toLocaleString("en-US")}</b></li><li className="flame"><Icon name="flame" size={20} />Study streak<b>{plural(streak.current, "day")}</b></li></ul>
        </aside>
      </div>);
  }

  // ---- subjects of a module ----
  if (mod && block) {
    const subjects = cat.subjects.filter((s) => s.module_id === mod.id).map((s) => { const ids = idsIn(cat, { subject: s.id }); return { s, x: summary(cat, rows, ids), ok: canOpen(ids) }; });
    const next = subjects.find((q) => q.ok && q.x.mcqs > q.x.tried);
    return shell(mod.id,
      <Banner title={mod.title} text={[plural(subjects.length, "subject"), plural(cat.topics.filter((t) => subjects.some((q) => q.s.id === t.subject_id)).length, "topic")].join(", ")} of={mod.title} prog={tried(summary(cat, rows, idsIn(cat, { module: mod.id })))} />,
      <><div className="pics">{subjects.map((q) => (
        <PicCard key={q.s.id} href={href.subject(q.s)} of={q.s.title} title={q.s.title} go="Open subject" tint={subjectStyle(q.s.title).tint} current={q === next} badge={q === next ? "Recommended next" : undefined} prog={tried(q.x)}
          tags={<><Tag icon="list">{plural(q.x.topics, "topic")}</Tag>{q.ok || !q.x.mcqs ? <Count icon="checkfile" n={q.x.mcqs} one="MCQ" /> : lockTag}</>} />))}</div><MinorsNote /></>);
  }

  // ---- modules of a block ----
  if (block) {
    const mods = modulesOf(cat, block.id), s = summary(cat, rows, idsIn(cat, { block: block.id }));
    return shell(block.id,
      <Banner title={block.title} text={[plural(mods.length, "module"), plural(s.topics, "topic")].join(", ")} of={block.title} prog={tried(s)} />,
      <div className={`pics n${mods.length}`}>{mods.map((m) => { const ids = idsIn(cat, { module: m.id }), x = summary(cat, rows, ids); return (
        <PicCard key={m.id} href={href.mod(m)} of={m.title} title={m.title} go="Open module" prog={tried(x)}
          tags={<><Tag icon="layers">{plural(cat.subjects.filter((q) => q.module_id === m.id).length, "subject")}</Tag>{canOpen(ids) || !x.mcqs ? <Count icon="checkfile" n={x.mcqs} one="MCQ" /> : lockTag}</>} />); })}</div>);
  }

  // ---- home of the bank ----
  return (
    <Fragment key="home"><PageHead icon="checkfile" title="MCQ Bank" text="Practise by block, module, subject and topic. Every option is explained." />{notice}
      <div className="pics">{cat.blocks.map((b) => { const ids = idsIn(cat, { block: b.id }), x = summary(cat, rows, ids), mods = modulesOf(cat, b.id); return (
        <PicCard key={b.id} href={href.block(b)} of={b.title} title={b.title} go="Open block" prog={tried(x)}
          tags={<><Tag icon="layers">{listWords(mods.map((m) => m.title))}</Tag>{canOpen(ids) || !x.mcqs ? <Count icon="checkfile" n={x.mcqs} one="MCQ" /> : lockTag}</>} />); })}</div></Fragment>);
}

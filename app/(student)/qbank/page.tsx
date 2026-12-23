import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Banner, Bar, Count, Crumbs, listWords, MINORS_HINT, pctText, PicCard, Ring, RingKey, subjectStyle, Tag, Thumb } from "@/components/ui";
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
  const trail: [string, string?][] = [["MCQ Bank", "/qbank"], ...(block ? [[block.title, href.block(block)] as [string, string]] : []), ...(mod ? [[mod.title, href.mod(mod)] as [string, string]] : []), ...(subject ? [[subject.title, href.subject(subject)] as [string, string]] : []), ...(topic || sp.pick ? [[topic?.title ?? "Practise"] as [string]] : [])];
  if (trail.at(-1)?.[1]) trail[trail.length - 1] = [trail.at(-1)![0]];
  const notice = sp.empty && <p className="notice info" role="status">Those questions are not open on your plan. <Link href="/plans" className="link">See plans</Link></p>;
  const progress = (pct: number, label = "Progress") => <div className="prog"><span>{label}</span><small>{pctText(pct)}</small><Bar pct={pct} /></div>;
  const shell = (banner: React.ReactNode, children: React.ReactNode) => <><Crumbs items={trail} />{banner}{notice}{children}</>;

  // ---- topic + mode ----
  if (subject && mod && block && (topic || sp.pick)) {
    const st = subjectStyle(subject.title), topics = cat.topics.filter((t) => t.subject_id === subject.id && cat.countOf(t.id).mcqs > 0), all = summary(cat, rows, topics.map((t) => t.id));
    const row = (t: Topic | null) => {
      const ids = t ? [t.id] : topics.map((x) => x.id), ok = canOpen(ids), n = t ? cat.countOf(t.id).mcqs : all.mcqs;
      return <label key={t?.id ?? "all"} className="pick"><input type="radio" name="topic" value={t?.id ?? ""} defaultChecked={topic ? topic.id === t?.id : !t} disabled={!ok} /><span className="mini" style={{ background: st.tint, color: st.color }}><Icon name={t ? st.icon : "layers"} size={20} /></span><b>{t?.title ?? `All of ${subject.title}`}</b>{ok ? <Tag icon="checkfile">{plural(n, "MCQ")}</Tag> : lockTag}</label>;
    };
    return shell(
      <Banner title={topic?.title ?? `${subject.title}, ${mod.title}`} text="Choose a topic, then choose how you want to practise." of={subject.title} chips={[["layers", block.title], ["layers", mod.title], [st.icon, subject.title]]} />,
      topics.length === 0 ? <p className="none boxed">{`No MCQs are published for ${subject.title} in ${mod.title}.`}</p> :
      <form action="/qbank/start" className="split even">
        <input type="hidden" name="subject" value={subject.id} />
        <section className="card" aria-label="Select a topic"><header className="card-head"><Icon name="layers" size={26} /><div><h2>Select a topic</h2><p>{`All topics with MCQs in ${subject.title}.`}</p></div></header>
          <div className="picks">{topics.length > 1 && row(null)}{topics.map(row)}</div></section>
        <section className="card" aria-label="Choose practice mode"><header className="card-head"><Icon name="target" size={26} /><div><h2>Choose practice mode</h2><p>Pick how you want to practise.</p></div></header>
          <div className="picks">
            <label className="pick mode"><input type="radio" name="mode" value="practice" defaultChecked={sp.mode !== "tutor"} /><span className="mini"><Icon name="checkfile" size={22} /></span><span><b>Practice mode</b><small>No explanations, no notes and no correct answers until the end.</small></span><span className="tag">Exam-like</span></label>
            <label className="pick mode"><input type="radio" name="mode" value="tutor" defaultChecked={sp.mode === "tutor"} /><span className="mini"><Icon name="cap" size={22} /></span><span><b>Tutor mode</b><small>Every option explained after you answer, with lecture and textbook notes at hand.</small></span><span className="tag">Guided learning</span></label>
          </div>
          <button className="btn wide">Start practice<Icon name="arrow" size={17} /></button></section>
      </form>);
  }

  // ---- topics of a subject ----
  if (subject && mod && block) {
    const st = subjectStyle(subject.title), topics = cat.topics.filter((t) => t.subject_id === subject.id), s = summary(cat, rows, topics.map((t) => t.id));
    const next = topics.find((t) => { const x = summary(cat, rows, [t.id]); return x.mcqs > x.tried && canOpen([t.id]); });
    return shell(
      <Banner title={`${subject.title} topics`} text={subject.title === "Minors" ? `${MINORS_HINT}.` : "Choose a topic to practise."} of={subject.title} hero={subject.title === "Physiology" ? "physiologyTopics" : undefined} chips={[["layers", block.title], ["layers", mod.title], [st.icon, subject.title]]} />,
      <div className="split wide-left">
        <div className="topic-rows">
          {topics.length === 0 && <p className="none boxed">{`No topics are published in ${subject.title} for ${mod.title}.`}</p>}
          {topics.map((t) => { const x = summary(cat, rows, [t.id]), ok = canOpen([t.id]); return (
            <Link key={t.id} href={x.mcqs && ok ? `/qbank?topic=${t.id}` : `/topic/${t.id}`} className={`topic-row${t.id === next?.id ? " current" : ""}`}>
              <Thumb of={subject.title} /><b>{t.title}</b>
              {ok ? <Count icon="checkfile" n={x.mcqs} one="MCQ" /> : lockTag}
              <span className="row-prog"><Bar pct={x.mcqPct} /><small>{pctText(x.mcqPct)}</small></span><i className="go"><Icon name="arrow" size={18} /></i>
            </Link>); })}
        </div>
        <aside className="card" aria-label="Subject progress">
          <header className="card-head"><span className="mini round"><Icon name={st.icon} size={22} /></span><div><h2>Subject progress</h2><p>{`${subject.title}, ${mod.title}`}</p></div></header>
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
    return shell(
      <Banner title={`${mod.title} subjects`} text="Select a subject to explore topics and begin practice." of={mod.title} hero={mod.title === "Foundation" ? "foundationHero" : mod.title === "CVS" ? "cardiovascular" : undefined} chips={[["layers", block.title], ["layers", `${mod.title} module`], ["target", plural(subjects.length, "subject")]]} />,
      <div className="pics">{subjects.map((q) => (
        <PicCard key={q.s.id} href={href.subject(q.s)} of={q.s.title} title={q.s.title} go="Open subject" tint={subjectStyle(q.s.title).tint} current={q === next} badge={q === next ? "Recommended next" : undefined}>
          <div className="tags"><Count icon="layers" n={q.x.topics} one="topic" />{q.ok || !q.x.mcqs ? <Count icon="checkfile" n={q.x.mcqs} one="MCQ" /> : lockTag}</div>{progress(q.x.mcqPct)}
        </PicCard>))}</div>);
  }

  // ---- modules of a block ----
  if (block) {
    const mods = modulesOf(cat, block.id), s = summary(cat, rows, idsIn(cat, { block: block.id })), subjects = cat.subjects.filter((x) => mods.some((m) => m.id === x.module_id)).length;
    return shell(
      <Banner title={`${block.title} modules`} text="Choose a module to continue structured practice." of={block.title} hero={block.title === "Block A" ? "blockAModules" : undefined} chips={[["layers", block.title], ["book", listWords(mods.map((m) => m.title))], ["target", "Structured MCQ practice"]]} />,
      <><section className="card band" aria-label={`${block.title} progress`}><span className="mini big"><Icon name="layers" size={28} /></span><div className="grow"><h2>{`${block.title} progress`}</h2><p>{`MCQs you have tried in ${block.title}.`}</p></div>
        <Ring size={96} total={s.mcqs} parts={[[s.tried, "var(--done)"]]} big={`${s.mcqPct}%`} small="Tried" />
        <dl><div><dt>Modules</dt><dd>{mods.length}</dd></div><div><dt>Subjects</dt><dd>{subjects}</dd></div><div><dt>MCQs</dt><dd>{s.mcqs.toLocaleString("en-US")}</dd></div></dl></section>
      <div className="pics two-up">{mods.map((m) => { const ids = idsIn(cat, { module: m.id }), x = summary(cat, rows, ids), names = cat.subjects.filter((q) => q.module_id === m.id).map((q) => q.title); return (
        <PicCard key={m.id} href={href.mod(m)} of={m.title} title={m.title} go="Open module"><p>{`${listWords(names)}.`}</p>
          <div className="tags"><Tag icon="layers">{plural(names.length, "subject")}</Tag>{canOpen(ids) || !x.mcqs ? <Count icon="checkfile" n={x.mcqs} one="MCQ" /> : lockTag}</div>{progress(x.mcqPct, "Module progress")}</PicCard>); })}</div></>);
  }

  // ---- home of the bank ----
  return shell(
    <Banner title="MCQ Bank" text="Practise MCQs by block, module, subject and topic." hero="mcqBank" chips={[["check", "Structured by block"], ["layers", "Drill by module and subject"], ["target", "Focused topics"], ["chart", "Track your progress"]]} />,
    <div className="pics big">{cat.blocks.map((b) => { const ids = idsIn(cat, { block: b.id }), x = summary(cat, rows, ids), mods = modulesOf(cat, b.id); return (
      <PicCard key={b.id} href={href.block(b)} of={b.title} title={b.title} go="Open block"><p>{`${listWords(mods.map((m) => m.title))}, six subjects in each module.`}</p>
        <div className="tags"><Tag icon="layers">{plural(mods.length, "module")}</Tag>{canOpen(ids) || !x.mcqs ? <Count icon="checkfile" n={x.mcqs} one="MCQ" /> : lockTag}</div>{progress(x.mcqPct)}</PicCard>); })}</div>);
}

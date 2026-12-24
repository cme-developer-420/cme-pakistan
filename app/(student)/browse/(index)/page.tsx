import Link from "@/components/Link";
import { Fragment } from "react";
import { Icon } from "@/components/Icon";
import { Num } from "@/components/Num";
import { Tabs } from "@/components/Tabs";
import { Bar, DoorCard, listWords, PageHead, Thumb, type IconName } from "@/components/ui";
import { getCatalog, plural } from "@/lib/student/catalog";
import { getProgressRows } from "@/lib/student/progress";
import { doneLine, idsIn, modulesOf, summary } from "@/lib/student/scope";

const TABS = [["modules", "Modules", "layers"], ["objectives", "Learning objectives", "target"], ["resources", "Resources", "book"]] as const;

/** Curriculum: choose a block (or a subject) once, and what is inside the chosen one stands under it, once. */
export default async function Browse({ searchParams }: { searchParams: Promise<{ by?: string; block?: string; subject?: string; tab?: string }> }) {
  const sp = await searchParams, bySubject = sp.by === "subject", tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "modules";
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const list = bySubject
    ? [...new Set(cat.subjects.map((s) => s.title))].map((n) => ({ key: n, title: n, ids: cat.subjects.filter((s) => s.title === n).flatMap((s) => idsIn(cat, { subject: s.id })) }))
    : cat.blocks.map((b) => ({ key: b.id, title: b.title, ids: idsIn(cat, { block: b.id }) }));
  const cur = list.find((x) => x.key === (bySubject ? sp.subject : sp.block)) ?? list[0];
  if (!cur) return <p className="none boxed">The curriculum could not be loaded. Please open this page again.</p>;
  const to = (key: string) => (bySubject ? `/browse?by=subject&subject=${encodeURIComponent(key)}` : `/browse?block=${key}`), at = to(cur.key), s = summary(cat, rows, cur.ids);
  // Links into the chosen block (its modules) or subject (the modules it is taught in).
  const inside = bySubject
    ? cat.subjects.filter((x) => x.title === cur.key).map((x) => { const m = cat.modules.find((q) => q.id === x.module_id)!; return { id: x.id, t: m.title, d: cat.blocks.find((b) => b.id === m.block_id)!.title, href: `/browse/${m.block_id}?module=${m.id}&subject=${x.id}`, x: summary(cat, rows, idsIn(cat, { subject: x.id })) }; })
    : modulesOf(cat, cur.key).map((m) => ({ id: m.id, t: m.title, d: "Six subjects", href: `/browse/${cur.key}?module=${m.id}`, x: summary(cat, rows, idsIn(cat, { module: m.id })) }));
  const goals = cat.topics.filter((t) => cur.ids.includes(t.id) && t.learning_objectives.length);
  const of = (k: string) => cat.notes.filter((n) => n.kind === k && n.topic_id && cur.ids.includes(n.topic_id)).length, q = bySubject ? "" : `&block=${cur.key}`;
  const res: [IconName, string, number, string][] = [["book", "Master Notes", of("master"), `/notes?kind=master${q}`], ["file", "Revision Notes", of("revision"), `/notes?kind=revision${q}`], ["checkfile", "MCQs", s.mcqs, bySubject ? "/qbank" : `/qbank?block=${cur.key}`]];
  return (
    <>
      <PageHead icon="layers" title="Curriculum" text={`1st Year MBBS: ${listWords([plural(cat.blocks.length, "block"), plural(cat.modules.length, "module"), "the same six subjects in each module"])}.`}>
        <Tabs label="Group the curriculum" at={bySubject ? "subject" : "block"} items={[{ key: "block", label: "By block", icon: "layers", href: "/browse" }, { key: "subject", label: "By subject", icon: "book", href: "/browse?by=subject" }]} /></PageHead>
      <Fragment key={bySubject ? "subjects" : "blocks"}>
        <nav className="choices" data-stay="" aria-label={bySubject ? "Choose a subject" : "Choose a block"}>{list.map((x) => { const y = summary(cat, rows, x.ids); return (
          <Link key={x.key} href={to(x.key)} scroll={false} className="choice-card" aria-current={x === cur ? "true" : undefined}>
            <Thumb of={x.title} /><span className="grow"><b>{x.title}</b>{y.topics ? <span className="bar-row"><Bar pct={y.pct} /><small><Num to={y.pct} end="%" /></small></span> : <small>No topics yet</small>}</span></Link>); })}</nav>
        <section aria-label={cur.title}>
          <div className="row-between"><Tabs label={`Inside ${cur.title}`} at={tab} items={TABS.map(([key, label, icon]) => ({ key, label, icon, href: key === "modules" ? at : `${at}&tab=${key}` }))} />
            <p className="facts">{[plural(inside.length, "module"), plural(s.topics, "topic"), plural(s.mcqs, "MCQ"), plural(s.notes, "note")].join(", ")}</p></div>
          <Fragment key={`${cur.key} ${tab}`}>
            {tab === "modules" && <div className={`doors${inside.length < 3 ? ` n${inside.length}` : ""}`}>{inside.map((m) => <DoorCard key={m.id} href={m.href} of={m.t} title={m.t} text={<>{m.d}<Bar pct={m.x.pct} /><span>{doneLine(m.x)}</span></>} />)}</div>}
            {tab === "objectives" && <section className="card" aria-label="Learning objectives">{goals.length ? goals.map((t) => <div key={t.id} className="goal-list"><Link className="link" href={`/topic/${t.id}`}>{t.title}</Link><ul>{t.learning_objectives.map((g) => <li key={g}>{g}</li>)}</ul></div>) : <p className="none">{`No learning objectives are published for ${cur.title}.`}</p>}</section>}
            {tab === "resources" && <div className="inside">{res.map(([i, t, n, href]) => <Link key={t} href={href}><span className="mini big"><Icon name={i} size={24} /></span><span className="grow"><b>{t}</b><small>{n ? `${n.toLocaleString("en-US")} published` : "None published yet"}</small></span><Icon name="chev" size={18} /></Link>)}</div>}
          </Fragment>
        </section>
      </Fragment>
    </>
  );
}

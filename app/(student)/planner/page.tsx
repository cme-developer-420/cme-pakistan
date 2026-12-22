import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Banner, Crumbs, listWords, Ring, RingKey, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { daysBetween } from "@/lib/student/plan-days";
import { getPlan } from "@/lib/student/planner";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { addDays, pktDate } from "@/lib/time";
import { DayTools, Regenerate } from "./DayTools";
import { PlanForm } from "./PlanForm";
import { planTree } from "./tree";

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
/** Emergency revision: the drawn place only. Packs, topic weights and minutes are not specified yet. */
const Emergency = () => (
  <section className="card emergency" aria-label="Emergency revision"><header className="card-head"><Icon name="flame" size={22} /><div><h2>Emergency revision</h2><p>A short pack for the last days before an exam.</p></div></header>
    <div className="trio-btns">{["24 hours", "48 hours", "7 days"].map((t) => <button key={t} type="button" disabled>{t}</button>)}</div><p className="none">No revision pack has been made for your blocks.</p></section>);

export default async function Planner({ searchParams }: { searchParams: Promise<{ view?: string; m?: string }> }) {
  const sp = await searchParams, v = await requireViewer(), today = pktDate();
  const title = <div className="page-title-row"><span className="mini big navy"><Icon name="calendar" size={28} /></span><div><h1>Study planner</h1><p>A day-by-day plan for the topics you choose.</p></div></div>;
  if (v.plan === "free") return <><Crumbs items={[["Planner"]]} />{title}<section className="unlock-bar unlock"><p><Icon name="lock" size={18} />The study planner is part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section><PlanForm disabled tree={await planTree()} today={today} initial={{ label: "", topics: [], days: 30, type: "mixed", off: [] }} /></>;
  const [plan, cat, rows] = await Promise.all([getPlan(), getCatalog(), getProgressRows()]);
  if (!plan) return (
    <><Crumbs items={[["Planner"]]} /><Banner title="Study planner" icon="calendar" of="Minors" text="Pick your topics and a finish date. CME spreads them over your study days."><p className="banner-act"><Link className="btn" href="/planner/new">Create a study plan<Icon name="arrow" size={17} /></Link></p></Banner><div className="split even"><section className="card"><h2>Your study plan</h2><p className="none">You have no study plan yet.</p></section><Emergency /></div></>);

  const items = plan.items.flatMap((i) => { const p = placeOf(cat, i.topic_id); return p ? [{ ...i, p, st: topicState(cat, rows, i.topic_id) }] : []; }), on = (d: string) => items.filter((i) => i.day === d);
  const all = daysBetween(plan.starts_on, plan.ends_on), study = all.filter((d) => !plan.off_dates.includes(d)), done = items.filter((i) => i.st === "done").length, late = items.filter((i) => i.day < today && i.st !== "done"), ahead = study.filter((d) => d >= today);
  const mine = on(today), next = ahead.filter((d) => d > today && on(d).length).slice(0, 3), mods = new Set(items.map((i) => i.p.mod.id)), subs = new Set(items.map((i) => i.p.subject.id)), blocks = [...new Set(items.map((i) => i.p.block.title))];
  const per = study.map((d) => on(d).length).filter(Boolean), target = per.length ? (Math.min(...per) === Math.max(...per) ? plural(per[0], "topic") : `${Math.min(...per)} to ${Math.max(...per)} topics`) : "No topics";
  const list = sp.view === "list", m = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m ?? "") ? sp.m! : (today < plan.starts_on ? plan.starts_on : today > plan.ends_on ? plan.ends_on : today).slice(0, 7), first = `${m}-01`;
  const start = addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7)), cells = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((_, i, a) => i < 35 || a[35].startsWith(m));
  const chip = (i: (typeof items)[number]) => { const s = subjectStyle(i.p.subject.title); return <Link key={i.topic_id} href={`/topic/${i.topic_id}`} className={`plan-chip-t ${i.st}`} style={{ background: s.tint, color: s.color }} prefetch={false}><b>{i.p.topic.title}</b><small>{i.p.subject.title}{i.st === "done" ? ", done" : ""}</small></Link>; };
  const card = (icon: Parameters<typeof Icon>[0]["name"], label: string, value: string, sub?: string) => <section className="stat" aria-label={label}><header><Icon name={icon} size={19} />{label}</header><b>{value}</b>{sub && <small>{sub}</small>}</section>;
  return (
    <><div className="page-title-row"><span className="mini big navy"><Icon name="calendar" size={28} /></span><div><h1>{plan.label}</h1><p>{fmt(plan.starts_on, { day: "numeric", month: "long" })} to {fmt(plan.ends_on, { day: "numeric", month: "long", year: "numeric" })}</p></div>
        <div className="title-side"><Link className="btn-navy" href="/planner/new"><Icon name="pen" size={17} />Edit plan</Link><Regenerate /></div></div>
      <div className="stats five plan-stats" role="group" aria-label="Your plan">{card("target", "Goal", listWords(blocks) || "No topics")}{card("calendar", "Duration", plural(all.length, "day"))}{card("book", "Coverage", plural(items.length, "topic"), `${plural(mods.size, "module")}, ${plural(subs.size, "subject")}`)}{card("checkfile", "Study days", plural(study.length, "day"), plan.off_dates.length ? `${plural(plan.off_dates.length, "day")} off` : undefined)}{card("clock", "Daily target", target)}</div>
      {late.length > 0 && <section className="unlock-bar" role="status"><p><Icon name="alert" size={18} />{ahead.length ? `${plural(late.length, "topic")} from earlier days ${late.length === 1 ? "is" : "are"} not done. ${ahead.length === 1 ? "One study day is" : `${ahead.length} study days are`} left.` : `The plan has ended and ${plural(late.length, "topic")} ${late.length === 1 ? "is" : "are"} not done. Choose a later finish date.`}</p>{ahead.length ? <Regenerate label="Move to the days left" main /> : <Link className="btn-navy" href="/planner/new">Edit plan</Link>}</section>}
      <div className="split plan-split">
        <section className="card" aria-label="Calendar"><header className="card-head"><nav className="seg" aria-label="View"><Link href={`/planner?m=${m}`} scroll={false} aria-current={list ? undefined : "page"}>Calendar view</Link><Link href={`/planner?view=list&m=${m}`} scroll={false} aria-current={list ? "page" : undefined}>List view</Link></nav>
            {!list && <div className="title-side"><Link className="icon-btn boxed" aria-label="Month before" scroll={false} href={`/planner?m=${addDays(first, -1).slice(0, 7)}`}><Icon name="back" size={17} /></Link><b>{fmt(first, { month: "long", year: "numeric" })}</b><Link className="icon-btn boxed" aria-label="Month after" scroll={false} href={`/planner?m=${addDays(first, 32).slice(0, 7)}`}><Icon name="chev" size={17} /></Link><Link className="btn-ghost" scroll={false} href="/planner">Today</Link></div>}</header>
          {list ? <ol className="plan-list">{study.map((d) => <li key={d} className={d === today ? "today" : ""}><b>{fmt(d, { weekday: "short", day: "numeric", month: "short" })}</b><span>{on(d).length ? on(d).map(chip) : <small>{d < today ? "Nothing was planned" : "Free day, for catching up"}</small>}</span></li>)}</ol>
            : <div className="cal" role="list">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((h) => <b key={h} aria-hidden="true">{h}</b>)}{cells.map((d) => { const off = plan.off_dates.includes(d), it = on(d); return (
              <div key={d} role="listitem" className={`${d.startsWith(m) ? "" : "out "}${off ? "off " : ""}${d === today ? "today" : ""}${it.length || off ? "" : " bare-day"}`}><time dateTime={d}><span className="cal-wd">{fmt(d, { weekday: "short" })} </span>{Number(d.slice(8))}</time>{off ? <small>Unavailable</small> : it.map(chip)}</div>); })}</div>}
        </section>
        <aside className="stack">
          <section className="card" aria-label="Plan progress"><h2>Plan progress</h2><div className="ring-row"><Ring size={112} total={items.length} parts={[[done, "var(--done)"]]} big={done ? `${Math.max(1, Math.round((done / items.length) * 100))}%` : <Icon name="calendar" size={22} />} small={done ? "Done" : undefined} /><RingKey rows={[["Topics done", done, "var(--done)"], ["Topics left", items.length - done, "var(--track)"], ["Study days left", ahead.length, "var(--blue-mid)"]]} /></div></section>
          <section className="card" aria-label="Today's plan"><header><h2>Today&apos;s plan</h2><small>{fmt(today, { weekday: "short", day: "numeric", month: "short" })}</small></header>{mine.length ? <><ul className="ticklist">{mine.map((i) => <li key={i.topic_id} className={i.st === "done" ? "on" : ""}><i>{i.st === "done" && <Icon name="check" size={13} />}</i><Link href={`/topic/${i.topic_id}`}><b>{i.p.topic.title}</b><small>{i.p.subject.title}, {i.p.mod.title}</small></Link></li>)}</ul>{mine.some((i) => i.st !== "done") && <Link className="btn block" href={`/topic/${mine.find((i) => i.st !== "done")!.topic_id}`}><Icon name="play" size={17} />Start studying</Link>}</> : <p className="none">{plan.off_dates.includes(today) ? "You marked today as unavailable." : "No topics are planned for today."}</p>}</section>
          <section className="card" aria-label="Upcoming"><header><h2>Upcoming</h2><Link className="link" href="/planner?view=list" scroll={false}>View all</Link></header>{next.length ? <ul className="lines tight">{next.map((d) => <li key={d}><span className="day-tile"><small>{fmt(d, { weekday: "short" })}</small><b>{fmt(d, { day: "numeric", month: "short" })}</b></span><span className="grow"><b>{on(d)[0].p.topic.title}</b><small>{on(d)[0].p.subject.title}{on(d).length > 1 ? `, and ${on(d).length - 1} more` : ""}</small></span></li>)}</ul> : <p className="none">Nothing is planned after today.</p>}</section>
          <section className="card" aria-label="Quick actions"><h2>Quick actions</h2><DayTools today={today > plan.starts_on ? today : plan.starts_on} end={plan.ends_on} off={plan.off_dates} inPlan={items.filter((i) => i.st !== "done").map((i) => ({ id: i.topic_id, title: `${i.p.topic.title} (${i.p.subject.title})` }))} others={cat.topics.filter((t) => !items.some((i) => i.topic_id === t.id)).map((t) => ({ id: t.id, title: `${t.title} (${placeOf(cat, t.id)?.subject.title ?? ""})` }))} /></section>
          <Emergency />
        </aside></div></>);
}

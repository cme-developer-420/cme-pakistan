import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Plate } from "@/components/Plate";
import { Banner, Bar, Count, Crumbs, DoorCard, listWords, MINORS_HINT, Ring, Strip, subjectStyle, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { cardCounts, myReviews, tally } from "@/lib/student/cards";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { blockPlate, idsIn, inOrder, modulesOf, scopeOf, type ScopeParams } from "@/lib/student/scope";
import { pktDay } from "@/lib/time";

const TABS: [string, IconName, string][] = [["", "layers", "By block"], ["due", "refresh", "Spaced repetition"], ["marked", "bookmark", "Marked cards"], ["recent", "clock", "Recently studied"]];

/** Flashcards: written and checked by the CME team, one drawn screen per step. There are no student decks (locked). */
export default async function Flashcards({ searchParams }: { searchParams: Promise<ScopeParams & { show?: string }> }) {
  const sp = await searchParams, v = await requireViewer(), free = v.plan === "free";
  const [cat, counts, reviews] = await Promise.all([getCatalog(), cardCounts(), free ? [] : myReviews(v.id)]);
  const { block, mod, subject } = scopeOf(cat, sp), of = (ids: string[]) => tally(counts, reviews, ids), all = of(cat.topics.map((t) => t.id));
  const locked = free && <section className="unlock-bar unlock"><p><Icon name="lock" size={18} />Flashcards are part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section>;
  const study = (q: string, label: string, more: string, main = true, icon: IconName = "play") => free ? <span className="tag locked"><Icon name="lock" size={15} />Paid plans</span>
    : <Link className={main ? "btn-navy" : "btn-ghost"} href={`/flashcards/study?${q}`} prefetch={false}><Icon name={icon} size={16} />{label}<span className="sr-only"> {more}</span></Link>;
  const cards = (n: number) => (n ? plural(n, "card") : "No cards yet");

  // ---- topic sets of a subject ----
  if (subject && mod && block) {
    const st = subjectStyle(subject.title), topics = cat.topics.filter((t) => t.subject_id === subject.id), x = of(topics.map((t) => t.id));
    return (
      <><Crumbs items={[["Flashcards", "/flashcards"], [block.title, `/flashcards?block=${block.id}`], [mod.title, `/flashcards?module=${mod.id}`], [subject.title]]} />
        <Banner title={subject.title} icon={st.icon} of={subject.title} text={`Cards for each topic of ${subject.title}, ${mod.title}.`} chips={[["layers", block.title], ["layers", mod.title]]} />
        {locked}
        <nav className="under-tabs plain" aria-label="Ways to study"><b aria-current="page">Topic sets ({topics.length})</b>
          {x.cards > 0 && !free && <><Link href={`/flashcards/study?subject=${subject.id}`} prefetch={false}>All cards ({x.cards})</Link><Link href={`/flashcards/study?subject=${subject.id}&set=due`} prefetch={false}>Quick review ({x.due} due)</Link></>}</nav>
        <div className="topic-rows">{topics.length === 0 && <p className="none boxed">No topics are published in {subject.title} for {mod.title}.</p>}
          {topics.map((t) => { const c = of([t.id]), pct = c.cards ? Math.round((c.seen / c.cards) * 100) : 0; return (
            <article key={t.id} className="topic-row"><span className="thumb" style={{ background: st.tint, color: st.color }}><Plate of={subject.title} /></span><span className="grow"><b>{t.title}</b><small>{cards(c.cards)}{c.due > 0 && `, ${c.due} due`}</small></span>
              {c.cards > 0 && <><span className="row-prog"><Bar pct={pct} /><small>{c.seen ? `${c.seen} of ${c.cards} studied` : "Not started"}</small></span>
                {c.seen === c.cards ? study(`topic=${t.id}`, "Review", t.title, true, "refresh") : study(`topic=${t.id}`, "Study", t.title, false)}</>}
            </article>); })}</div></>);
  }

  // ---- subjects of a module ----
  if (mod && block) return (
    <><Banner tone="light" icon="cards" title="Flashcards" text="Short cards for quick recall, one fact each." of={mod.title} />
      <Crumbs items={[["Flashcards", "/flashcards"], [block.title, `/flashcards?block=${block.id}`], [mod.title]]} />{locked}
      <div className="page-title-row"><span className="mini big"><Icon name="layers" size={28} /></span><div><h2>{mod.title}</h2><p>Select a subject to see its card sets.</p></div></div>
      <div className="doors">{cat.subjects.filter((s) => s.module_id === mod.id).map((s) => { const c = of(idsIn(cat, { subject: s.id })), st = subjectStyle(s.title); return <DoorCard key={s.id} href={`/flashcards?subject=${s.id}`} of={s.title} title={s.title} tint={st.tint} spine={st.color} text={c.cards ? cards(c.cards) : s.title === "Minors" ? MINORS_HINT : undefined} />; })}</div></>);

  // ---- modules of a block ----
  if (block) return (
    <><Banner tone="light" icon="cards" title="Flashcards" text="Short cards for quick recall, one fact each." of={blockPlate(cat, block.id)} />
      <Crumbs items={[["Flashcards", "/flashcards"], [block.title]]} />{locked}
      <div className="page-title-row"><span className="mini big"><Icon name="layers" size={28} /></span><div><h2>{block.title}</h2><p>Select a module to see its flashcards.</p></div></div>
      <div className="doors two-up">{modulesOf(cat, block.id).map((m) => { const c = of(idsIn(cat, { module: m.id })); return <DoorCard key={m.id} href={`/flashcards?module=${m.id}`} of={m.title} title={m.title} text={<span className="tags"><Count icon="layers" n={cat.subjects.filter((s) => s.module_id === m.id).length} one="subject" /><Count icon="cards" n={c.cards} one="card" /></span>} />; })}</div></>);

  // ---- home ----
  const tab = TABS.find(([k]) => k === (sp.show ?? "")) ?? TABS[0], studied = inOrder(cat).map((t) => ({ t, c: of([t.id]), last: reviews.filter((r) => r.topic_id === t.id && r.last_at).map((r) => r.last_at!).sort().at(-1) }));
  const list = (rows: { id: string; title: string; sub: string; end: React.ReactNode }[], none: string) => rows.length ? <section className="card" aria-label={tab[2]}><ul className="lines">{rows.map((r) => <li key={r.id}><span className="mini"><Icon name="cards" size={18} /></span><span className="grow"><b>{r.title}</b><small>{r.sub}</small></span>{r.end}</li>)}</ul></section> : <p className="none boxed">{none}</p>;
  const lockedTab = free ? "Your own review list starts with a paid plan." : null;
  let body: React.ReactNode;
  if (tab[0] === "due") body = <>{all.due > 0 && <div className="section-row"><p>{plural(all.due, "card")} to review today. Cards you find hard come back sooner.</p>{study("set=due", "Review all due cards", "")}</div>}{list(studied.filter((x) => x.c.due).map((x) => ({ id: x.t.id, title: x.t.title, sub: `${placeOf(cat, x.t.id)!.subject.title}, ${x.c.due} due`, end: study(`topic=${x.t.id}&set=due`, "Review", x.t.title, false, "refresh") })), lockedTab ?? "No cards are due. A card comes back here on the day you are likely to need it.")}</>;
  else if (tab[0] === "marked") {
    const mine = reviews.filter((r) => r.marked && placeOf(cat, r.topic_id)).slice(0, 100);
    const { data } = mine.length ? await createAdminClient().from("flashcards").select("id, front").in("id", mine.map((r) => r.card_id)) : { data: [] };
    body = <>{mine.length > 0 && <div className="section-row"><p>Only the cards you marked while studying.</p>{study("set=marked", "Study marked cards", "")}</div>}{list(mine.map((r) => ({ id: r.card_id, title: data?.find((c) => c.id === r.card_id)?.front ?? "", sub: placeOf(cat, r.topic_id)!.topic.title, end: null })), lockedTab ?? "Mark a card while you study it and it is kept here.")}</>;
  } else if (tab[0] === "recent") body = list(studied.filter((x) => x.last).sort((a, b) => b.last!.localeCompare(a.last!)).slice(0, 10).map((x) => ({ id: x.t.id, title: x.t.title, sub: `${x.c.seen} of ${x.c.cards} studied, last on ${pktDay(x.last!)}`, end: study(`topic=${x.t.id}`, "Continue", x.t.title, false) })), lockedTab ?? "The card sets you study are listed here.");
  else body = <div className="doors">{cat.blocks.map((b) => { const c = of(idsIn(cat, { block: b.id })); return <DoorCard key={b.id} href={`/flashcards?block=${b.id}`} of={blockPlate(cat, b.id)} title={b.title} text={`${listWords(modulesOf(cat, b.id).map((m) => m.title))}${c.cards ? `, ${cards(c.cards)}` : ""}`} />; })}</div>;
  return (
    <><Crumbs items={[["Flashcards"]]} />
      <div className="page-title-row"><span className="mini big navy"><Icon name="cards" size={28} /></span><div><h1>Flashcards</h1><p>Short cards for active recall, written and checked by the CME team.</p></div>
        {!free && <section className="card your-progress" aria-label="Your progress"><Ring size={64} total={all.cards} parts={[[all.seen, "var(--done)"]]} big={<Icon name="cards" size={20} />} /><span><b>Your progress</b><small>{all.seen ? `${all.seen} of ${plural(all.cards, "card")} studied` : all.cards ? `${plural(all.cards, "card")} to start` : "Starts with your first card"}</small></span></section>}</div>
      {locked}
      <nav className="pill-tabs even" aria-label="Flashcards">{TABS.map(([k, i, t]) => <Link key={k} href={k ? `/flashcards?show=${k}` : "/flashcards"} scroll={false} aria-current={k === tab[0] ? "page" : undefined}><Icon name={i} size={18} />{t}</Link>)}</nav>
      {body}
      <Strip items={[["target", "Active recall", "Answer first, then turn the card"], ["refresh", "Spaced repetition", "Hard cards return sooner"], ["layers", "Follows your curriculum", "Block, module, subject, topic"], ["shield", "Checked by a second person", "Every card has its source"]]} /></>);
}

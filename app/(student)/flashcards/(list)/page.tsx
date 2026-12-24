import Link from "@/components/Link";
import { Fragment } from "react";
import { Icon } from "@/components/Icon";
import { Tabs } from "@/components/Tabs";
import { Banner, Bar, Count, Crumbs, DoorCard, listWords, MINORS_HINT, MinorsNote, PageHead, Ring, Strip, Thumb, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { cardCounts, myReviews, tally } from "@/lib/student/cards";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { idsIn, inOrder, modulesOf, scopeOf, type ScopeParams } from "@/lib/student/scope";
import { pktDay } from "@/lib/time";

const TABS: [string, IconName, string][] = [["", "layers", "By block"], ["due", "refresh", "Spaced repetition"], ["marked", "bookmark", "Marked cards"], ["recent", "clock", "Recently studied"]];

/** Flashcards: written and checked by the CME team, one drawn screen per step. There are no student decks (locked). */
export default async function Flashcards({ searchParams }: { searchParams: Promise<ScopeParams & { show?: string }> }) {
  const sp = await searchParams, v = await requireViewer(), free = v.plan === "free";
  const [cat, counts, reviews] = await Promise.all([getCatalog(), cardCounts(), free ? [] : myReviews(v.id)]);
  const { block, mod, subject } = scopeOf(cat, sp), of = (ids: string[]) => tally(counts, reviews, ids), all = of(cat.topics.map((t) => t.id));
  const locked = free && <section className="unlock-bar unlock"><p><Icon name="lock" size={18} />Flashcards are part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section>;
  const study = (q: string, label: string, more: string, main = true, icon: IconName = "play") => free ? <span className="tag locked"><Icon name="lock" size={15} />Paid plans</span>
    : <Link className={main ? "btn" : "btn-ghost"} href={`/flashcards/study?${q}`} prefetch={false}><Icon name={icon} size={16} />{label}<span className="sr-only">{` ${more}`}</span></Link>;
  const cards = (n: number) => (n ? plural(n, "card") : "0 cards");

  /** How many cards of this place were studied, and how many are due. */
  const seen = (x: { cards: number; seen: number }): [number, string] | undefined => (x.cards ? [Math.round((x.seen / x.cards) * 100), `${x.seen} of ${plural(x.cards, "card")} studied`] : undefined);

  // ---- topic sets of a subject ----
  if (subject && mod && block) {
    const topics = cat.topics.filter((t) => t.subject_id === subject.id), x = of(topics.map((t) => t.id));
    return (
      <Fragment key={subject.id}><Crumbs items={[["Flashcards", "/flashcards"], [block.title, `/flashcards?block=${block.id}`], [mod.title, `/flashcards?module=${mod.id}`]]} />
        <Banner title={subject.title} of={subject.title} text={subject.title === "Minors" ? `${MINORS_HINT}.` : "One set of cards for each topic."} prog={seen(x)} />
        {locked}
        {x.cards > 0 && !free && <div className="row-between"><p className="facts">{`${plural(topics.length, "topic")}, ${x.due} due today`}</p><div className="title-side">{x.due > 0 && study(`subject=${subject.id}&set=due`, "Review due cards", "", true, "refresh")}{study(`subject=${subject.id}`, "Study all cards", "", x.due === 0)}</div></div>}
        <div className="topic-rows">{topics.length === 0 && <p className="none boxed">{`No topics are published in ${subject.title} for ${mod.title}.`}</p>}
          {topics.map((t) => { const c = of([t.id]), pct = c.cards ? Math.round((c.seen / c.cards) * 100) : 0; return (
            <article key={t.id} className="topic-row"><Thumb of={subject.title} /><span className="grow"><b>{t.title}</b><small>{`${cards(c.cards)}${c.due > 0 ? `, ${c.due} due` : ""}`}</small></span>
              {c.cards > 0 && <><span className="row-prog"><Bar pct={pct} /><small>{c.seen ? `${c.seen} of ${c.cards} studied` : "Not started"}</small></span>
                <div className="title-side">{study(`topic=${t.id}`, "Study", t.title, false)}{!free && <Link className="btn-ghost" href={`/flashcards/review?topic=${t.id}`}><Icon name="cards" size={16} />Review all<span className="sr-only">{` ${t.title}`}</span></Link>}</div></>}
            </article>); })}</div></Fragment>);
  }

  // ---- subjects of a module ----
  if (mod && block) { const subjects = cat.subjects.filter((s) => s.module_id === mod.id), x = of(idsIn(cat, { module: mod.id })); return (
    <Fragment key={mod.id}><Crumbs items={[["Flashcards", "/flashcards"], [block.title, `/flashcards?block=${block.id}`]]} />
      <Banner title={mod.title} of={mod.title} text={[plural(subjects.length, "subject"), cards(x.cards)].join(", ")} prog={seen(x)} />{locked}
      <div className="doors">{subjects.map((s) => <DoorCard key={s.id} href={`/flashcards?subject=${s.id}`} of={s.title} title={s.title} text={cards(of(idsIn(cat, { subject: s.id })).cards)} />)}</div><MinorsNote /></Fragment>); }

  // ---- modules of a block ----
  if (block) { const mods = modulesOf(cat, block.id), x = of(idsIn(cat, { block: block.id })); return (
    <Fragment key={block.id}><Crumbs items={[["Flashcards", "/flashcards"]]} />
      <Banner title={block.title} of={block.title} text={[plural(mods.length, "module"), cards(x.cards)].join(", ")} prog={seen(x)} />{locked}
      <div className={`doors n${mods.length}`}>{mods.map((m) => <DoorCard key={m.id} href={`/flashcards?module=${m.id}`} of={m.title} title={m.title} text={<span className="tags"><Count icon="layers" n={cat.subjects.filter((s) => s.module_id === m.id).length} one="subject" /><Count icon="cards" n={of(idsIn(cat, { module: m.id })).cards} one="card" /></span>} />)}</div></Fragment>); }

  // ---- home ----
  const tab = TABS.find(([k]) => k === (sp.show ?? "")) ?? TABS[0], studied = inOrder(cat).map((t) => ({ t, c: of([t.id]), last: reviews.filter((r) => r.topic_id === t.id && r.last_at).map((r) => r.last_at!).sort().at(-1) }));
  const list = (rows: { id: string; title: string; sub: string; end: React.ReactNode }[], none: string) => rows.length ? <section className="card" aria-label={tab[2]}><ul className="lines">{rows.map((r) => <li key={r.id}><span className="mini"><Icon name="cards" size={18} /></span><span className="grow"><b>{r.title}</b><small>{r.sub}</small></span>{r.end}</li>)}</ul></section> : <p className="none boxed">{none}</p>;
  const lockedTab = free ? "Your own review list starts with a paid plan." : null;
  let body: React.ReactNode;
  if (tab[0] === "due") body = <>{all.due > 0 && <div className="row-between"><p>{`${plural(all.due, "card")} to review today. Cards you find hard come back sooner.`}</p>{study("set=due", "Review all due cards", "")}</div>}{list(studied.filter((x) => x.c.due).map((x) => ({ id: x.t.id, title: x.t.title, sub: `${placeOf(cat, x.t.id)!.subject.title}, ${x.c.due} due`, end: study(`topic=${x.t.id}&set=due`, "Review", x.t.title, false, "refresh") })), lockedTab ?? "No cards are due. A card comes back here on the day you are likely to need it.")}</>;
  else if (tab[0] === "marked") {
    const mine = reviews.filter((r) => r.marked && placeOf(cat, r.topic_id)).slice(0, 100);
    const { data } = mine.length ? await createAdminClient().from("flashcards").select("id, front").in("id", mine.map((r) => r.card_id)) : { data: [] };
    body = <>{mine.length > 0 && <div className="row-between"><p>Only the cards you marked while studying.</p>{study("set=marked", "Study marked cards", "")}</div>}{list(mine.map((r) => ({ id: r.card_id, title: data?.find((c) => c.id === r.card_id)?.front ?? "", sub: placeOf(cat, r.topic_id)!.topic.title, end: null })), lockedTab ?? "Mark a card while you study it and it is kept here.")}</>;
  } else if (tab[0] === "recent") body = list(studied.filter((x) => x.last).sort((a, b) => b.last!.localeCompare(a.last!)).slice(0, 10).map((x) => ({ id: x.t.id, title: x.t.title, sub: `${x.c.seen} of ${x.c.cards} studied, last on ${pktDay(x.last!)}`, end: study(`topic=${x.t.id}`, "Continue", x.t.title, false) })), lockedTab ?? "The card sets you study are listed here.");
  else body = <div className="doors">{cat.blocks.map((b) => { const c = of(idsIn(cat, { block: b.id })); return <DoorCard key={b.id} href={`/flashcards?block=${b.id}`} of={b.title} title={b.title} text={<>{listWords(modulesOf(cat, b.id).map((m) => m.title))}<span>{cards(c.cards)}</span></>} />; })}</div>;
  return (
    <Fragment key="home">
      <PageHead icon="cards" title="Flashcards" text="Short cards for active recall, written and checked by the CME team.">
        <section className="card your-progress" aria-label="Your progress"><Ring size={60} total={all.cards} parts={[[all.seen, "var(--done)"]]} big={all.cards ? Math.round((all.seen / all.cards) * 100) : 0} /><div><h2>Your progress</h2><p>{`${all.seen} of ${plural(all.cards, "card")} studied`}</p></div></section></PageHead>
      {locked}
      <Tabs label="Flashcards" at={tab[0]} items={TABS.map(([key, icon, label]) => ({ key, icon, label, href: key ? `/flashcards?show=${key}` : "/flashcards" }))} />
      <Fragment key={tab[0]}>{body}</Fragment>
      <Strip items={[["target", "Active recall", "Answer first, then turn the card"], ["refresh", "Hard cards return sooner", "Easy ones wait longer"], ["layers", "Follows your curriculum", "Block, module, subject, topic"], ["shield", "Checked by our team", "Before it opens here"]]} /></Fragment>);
}

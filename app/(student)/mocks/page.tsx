import { SubmitButton } from "@/components/Form";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Banner, Blank, Crumbs, DoorCard, listWords, Strip } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, plural, type Catalog } from "@/lib/student/catalog";
import { startMock } from "@/lib/student/mock-actions";
import { modulesOf } from "@/lib/student/scope";
import { isTestTitle, seesTest } from "@/lib/student/test-content";
import { pktDay } from "@/lib/time";

type Mock = { id: string; title: string; question_count: number; time_limit_minutes: number; scope: { label?: string } };
const span = (m: number) => (m >= 60 && m % 60 === 0 ? plural(m / 60, "hour") : plural(m, "minute"));

/** Block a mock belongs to: its scope label is a path of the tree ("Block A › Blood") or a title in it. Null = whole year. */
function blockOf(cat: Catalog, label = "") {
  const parts = label.split(/[›>/,]/).map((x) => x.trim().toLowerCase()), has = (t: string) => parts.includes(t.toLowerCase());
  return cat.blocks.find((b) => has(b.title)) ?? cat.blocks.find((b) => modulesOf(cat, b.id).some((m) => has(m.title))) ?? null;
}

/** Mock Exams: choose a block, then CME mock tests or past papers. A mock is always the exam hall: no notes, no help. */
export default async function Mocks({ searchParams }: { searchParams: Promise<{ block?: string; view?: string }> }) {
  const sp = await searchParams, v = await requireViewer(), free = v.plan === "free";
  const [cat, { data }, { data: mine }] = await Promise.all([
    getCatalog(),
    (await createClient()).from("mock_exams").select("id,title,question_count,time_limit_minutes,scope").eq("status", "published").order("published_at", { ascending: false }),
    createAdminClient().from("mock_sessions").select("id,mock_id,score,total,submitted_at").eq("student_id", v.id).order("started_at", { ascending: false }).limit(200),
  ]);
  const mocks = ((data ?? []) as Mock[]).filter((m) => seesTest(v.email) || !isTestTitle(m.title)), block = cat.blocks.find((b) => b.id === sp.block), papers = sp.view === "papers";
  const locked = free && <section className="unlock-bar unlock"><p><Icon name="lock" size={18} />Mock exams are part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section>;
  const row = (m: Mock) => {
    const own = (mine ?? []).filter((x) => x.mock_id === m.id), running = own.some((x) => !x.submitted_at), past = own.filter((x) => x.submitted_at).slice(0, 3);
    return (
      <article key={m.id} className="mock-card"><span className="mini big"><Icon name="checkfile" size={26} /></span>
        <div className="grow"><h3>{m.title}</h3><p>{m.scope.label || "Whole year"}</p>{past.map((x) => <Link key={x.id} className="link" href={`/mock/${x.id}/result`}>{`Scored ${x.score ?? ""} of ${x.total ?? ""} on ${pktDay(x.submitted_at!)}`}</Link>)}</div>
        <span className="fact"><Icon name="clock" size={19} />{span(m.time_limit_minutes)}</span><span className="fact"><Icon name="help" size={19} />{plural(m.question_count, "MCQ")}</span>
        {free ? <span className="tag locked"><Icon name="lock" size={15} />Paid plans</span> : <form action={startMock}><input type="hidden" name="mock" value={m.id} /><SubmitButton className="btn-navy" busy="Opening…">{running ? "Resume exam" : "Start exam"}</SubmitButton></form>}
      </article>);
  };

  if (!block) {
    const wide = mocks.filter((m) => !blockOf(cat, m.scope.label));
    return (
      <>
        <Banner title="Mock exams" icon="checkfile" hero="mocks" text="Timed exams under the same conditions as the hall, marked the moment you submit." />
        {locked}
        <h2 className="block-title">Select a block</h2>
        <div className="doors navy">{cat.blocks.map((b) => { const n = mocks.filter((m) => blockOf(cat, m.scope.label)?.id === b.id).length; return <DoorCard key={b.id} href={`/mocks?block=${b.id}`} of={b.title} title={b.title} text={`${listWords(modulesOf(cat, b.id).map((m) => m.title))}, ${plural(n, "mock exam")}`} />; })}</div>
        {wide.length > 0 && <section aria-label="Whole year"><h2 className="block-title">Whole year</h2><div className="mock-list">{wide.map(row)}</div></section>}
        <Strip items={[["timer", "Real exam conditions", "One timer that keeps running"], ["layers", "Follows your curriculum", "Block, module or subject"], ["chart", "Marked at once", "Every option explained after"], ["target", "Find weak areas", "Wrong answers go to Saved Work"]]} />
      </>);
  }
  const list = mocks.filter((m) => blockOf(cat, m.scope.label)?.id === block.id), at = `/mocks?block=${block.id}`;
  return (
    <>
      <Crumbs items={[["Mock Exams", "/mocks"], [block.title]]} />
      <Banner tone="light" icon="checkfile" title={`${block.title} mock exams`} text={`${listWords(modulesOf(cat, block.id).map((m) => m.title))}.`} of={block.title} />
      <nav className="block-tabs" aria-label="Blocks">{cat.blocks.map((b) => <Link key={b.id} href={`/mocks?block=${b.id}${papers ? "&view=papers" : ""}`} aria-current={b.id === block.id ? "page" : undefined}><Icon name="layers" size={24} /><span><b>{b.title}</b><small>{listWords(modulesOf(cat, b.id).map((m) => m.title))}</small></span></Link>)}</nav>
      {locked}
      <nav className="two-doors" aria-label="Kind of exam">
        <Link href={`${at}&view=papers`} aria-current={papers ? "page" : undefined}><span className="mini big"><Icon name="file" size={28} /></span><span><b>Past papers</b><small>{`University papers of ${block.title}`}</small></span></Link>
        <Link href={at} aria-current={papers ? undefined : "page"}><span className="mini big"><Icon name="cap" size={28} /></span><span><b>CME mock tests</b><small>Written and checked by the CME team</small></span></Link></nav>
      {papers ? <section aria-label="Past papers"><h2 className="block-title">{`Past papers, ${block.title}`}</h2><section className="card"><Blank icon="file" title="There are no past papers on CME">A paper is listed here once its answer key has been checked.</Blank></section></section>
        : <section aria-label="CME mock tests"><h2 className="block-title">{`CME mock tests, ${block.title}`}</h2>{list.length ? <div className="mock-list">{list.map(row)}</div> : <section className="card"><Blank icon="checkfile" title={`No mock test is published for ${block.title}`} action={<Link className="btn-ghost" href={`/qbank?block=${block.id}`}>{`Practise ${block.title} MCQs`}</Link>}>New tests are listed here as soon as they are checked.</Blank></section>}</section>}
    </>);
}

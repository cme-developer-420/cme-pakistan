import { Icon } from "@/components/Icon";
import { Tabs } from "@/components/Tabs";
import { Bar, Blank, PageHead, Ring, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";

const TABS: [string, IconName, string, string][] = [
  ["", "stethoscope", "OSPE practice", "There are no OSPE stations on CME."], ["viva", "users", "Viva QBank", "There are no viva questions on CME."],
  ["cases", "file", "OSCE cases", "There are no OSCE cases on CME."], ["spotters", "eye", "Spotters", "There are no spotters on CME."],
  ["performance", "chart", "My performance", "You have not done a station, so there is nothing to show."]];

/** OSPE / Viva: the drawn places only. Station format, rubric, marking and pictures are not specified yet, so nothing is made up. */
export default async function Ospe({ searchParams }: { searchParams: Promise<{ tab?: string; subject?: string }> }) {
  const [sp, cat] = await Promise.all([searchParams, getCatalog(), requireViewer()]), names = [...new Set(cat.subjects.map((s) => s.title))], subject = names.find((n) => n === sp.subject), tab = TABS.find(([k]) => k === (sp.tab ?? "")) ?? TABS[0];
  const to = (k: string) => { const q = `${new URLSearchParams({ ...(k && { tab: k }), ...(subject && { subject }) })}`; return q ? `/ospe?${q}` : "/ospe"; };
  return (
    <><PageHead icon="stethoscope" title="OSPE / Viva" text="Practical stations, viva questions and spotters." />
      <Tabs label="Sections" at={tab[0]} items={TABS.map(([key, icon, label]) => ({ key, icon, label, href: to(key) }))} />
      {tab[0] === "performance" ? (
        <section key="performance" className="card perf" aria-label={tab[2]}><Ring size={148} total={1} parts={[]} big={0} small="Marked" />
          <ul className="bars">{names.map((n) => <li key={n}><b>{n}</b><Bar pct={0} /><span className="num">0%</span></li>)}</ul><p className="none">No station has been marked yet.</p></section>
      ) : (
        <section key={tab[0]} className="card" aria-label={tab[2]}>
          <form className="filter">{tab[0] && <input type="hidden" name="tab" value={tab[0]} />}<label>Subject<select name="subject" defaultValue={subject ?? ""}><option value="">All subjects</option>{names.map((n) => <option key={n}>{n}</option>)}</select></label><button className="btn-ghost"><Icon name="search" size={16} />Show</button></form>
          <Blank icon={tab[1]} title={subject ? `Nothing for ${subject} yet` : "Nothing here yet"}>{tab[3]}</Blank></section>)}
    </>);
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Bar, Crumbs, Ring, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";

const TABS: [string, IconName, string, string][] = [
  ["", "stethoscope", "OSPE practice", "There are no OSPE stations on CME."], ["viva", "users", "Viva QBank", "There are no viva questions on CME."],
  ["cases", "file", "OSCE cases", "There are no OSCE cases on CME."], ["spotters", "eye", "Spotters", "There are no spotters on CME."],
  ["performance", "chart", "My performance", "You have not done a station, so there is nothing to show."]];

/** OSPE / Viva: the drawn places only. Station format, rubric, marking and pictures are not specified yet, so nothing is made up. */
export default async function Ospe({ searchParams }: { searchParams: Promise<{ tab?: string; subject?: string }> }) {
  await requireViewer();
  const sp = await searchParams, cat = await getCatalog(), names = [...new Set(cat.subjects.map((s) => s.title))], subject = names.find((n) => n === sp.subject), tab = TABS.find(([k]) => k === (sp.tab ?? "")) ?? TABS[0];
  const to = (k: string) => `/ospe?${new URLSearchParams({ ...(k && { tab: k }), ...(subject && { subject }) })}`;
  return (
    <><Crumbs items={[["OSPE / Viva"]]} />
      <div className="page-title-row"><span className="mini big navy"><Icon name="stethoscope" size={28} /></span><div><h1>OSPE / Viva</h1><p>Practical stations and viva questions.</p></div></div>
      <nav className="pill-tabs" aria-label="Sections">{TABS.map(([k, icon, label]) => <Link key={k} href={to(k)} aria-current={tab[0] === k ? "page" : undefined}><Icon name={icon} size={17} />{label}</Link>)}</nav>
      <div className="split wide-left ospe">
        <section className="card" aria-label={tab[2]}><header><h2>{tab[2]}</h2><form className="day-form"><input type="hidden" name="tab" value={tab[0]} /><label>Subject<select name="subject" defaultValue={subject ?? ""}><option value="">All subjects</option>{names.map((n) => <option key={n}>{n}</option>)}</select></label><button className="btn-ghost">Show</button></form></header>
          <div className="station"><span className="mini big"><Icon name={tab[1]} size={30} /></span><div><b>{subject ?? "All subjects"}</b><p>{tab[3]}</p></div></div></section>
        <aside className="card" aria-label="Performance"><h2>Performance</h2><div className="ring-row"><Ring size={112} total={1} parts={[]} big={<Icon name="chart" size={22} />} /><ul className="bars">{names.map((n) => <li key={n}><span>{n}</span><Bar pct={0} /></li>)}</ul></div><p className="none">No station has been marked.</p></aside>
      </div></>);
}

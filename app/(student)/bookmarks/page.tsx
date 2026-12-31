import { SubmitButton } from "@/components/Form";
import Link from "@/components/Link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Tabs } from "@/components/Tabs";
import { Blank, PageHead, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { removeBookmark } from "@/lib/student/actions";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { studentPools } from "@/lib/student/start";
import { pktDay } from "@/lib/time";

type Row = { id: string; icon: IconName; href: string | null; title: string; where: string; end?: ReactNode };
const cut = (s: string) => (s.length > 130 ? `${s.slice(0, 130)}…` : s);

/** Saved Work: four sections, and the list of the chosen one under them. */
export default async function SavedWork({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const v = await requireViewer(), sb = await createClient(), show = (await searchParams).show;
  const [cat, pools, { data: marks }, { data: own }, { data: lines }] = await Promise.all([ // RLS: this student's own rows only
    getCatalog(), studentPools(v.id),
    sb.from("bookmarks").select("target_type,target_id").order("created_at", { ascending: false }).limit(300),
    sb.from("own_notes").select("id,topic_id,body,updated_at").order("updated_at", { ascending: false }).limit(300),
    sb.from("highlights").select("id,note_id,selected_text,created_at").order("created_at", { ascending: false }).limit(300),
  ]);
  const ids = (t: string) => (marks ?? []).filter((m) => m.target_type === t).map((m) => m.target_id as string), wrong = [...pools.wrong].slice(0, 300), ask = [...new Set([...ids("mcq"), ...wrong])];
  const { data: found } = ask.length ? await sb.from("mcqs").select("id,public_id,stem,topic_id").in("id", ask) : { data: [] }; // RLS: only what the plan can read
  const mcq = new Map((found ?? []).filter((m) => placeOf(cat, m.topic_id)).map((m) => [m.id as string, m]));
  const line = (id: string | null) => { const p = placeOf(cat, id); return p ? `${p.topic.title}, ${p.subject.title}` : ""; };
  const question = (id: string, end?: ReactNode): Row[] => { const m = mcq.get(id); return m ? [{ id, icon: "checkfile", href: `/qbank/start?mcq=${id}&mode=tutor`, title: cut(m.stem), where: `${m.public_id}, ${line(m.topic_id)}`, end }] : []; };
  const file = (id: string) => cat.notes.find((x) => x.id === id), open = (n: { id: string }) => `/read/note/${n.id}`;
  const drop = (type: string, id: string, t: string) => <form action={removeBookmark} className="over"><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><SubmitButton className="link-btn" busy="Removing…" aria-label={`Remove bookmark: ${t}`}>Remove</SubmitButton></form>;
  const rows = {
    marks: (marks ?? []).flatMap((m): Row[] => { const id = m.target_id as string; if (m.target_type === "mcq") return question(id, drop("mcq", id, "question")); const n = file(id); return n ? [{ id, icon: "file", href: open(n), title: n.title, where: line(n.topic_id), end: drop(m.target_type, id, n.title) }] : []; }),
    mistakes: wrong.flatMap((id) => question(id)),
    notes: (own ?? []).filter((n) => placeOf(cat, n.topic_id)).map((n): Row => { const f = cat.notes.find((x) => x.topic_id === n.topic_id && !x.locked); return { id: n.id, icon: "pen", href: f ? open(f) : `/topic/${n.topic_id}`, title: cut(n.body), where: [line(n.topic_id), pktDay(n.updated_at)].filter(Boolean).join(", ") }; }),
    highlights: (lines ?? []).flatMap((h): Row[] => { const n = file(h.note_id); return n ? [{ id: h.id, icon: "pen", href: open(n), title: cut(h.selected_text), where: `${n.title}, ${pktDay(h.created_at)}` }] : []; }),
  };
  const TABS = [["marks", "bookmark", "Bookmarks", "Nothing saved yet", "Save a note or a question and it waits for you here."], ["mistakes", "alert", "Mistake Book", "No mistakes to go over", "A question you answer wrongly waits here until you get it right."], ["notes", "pen", "My notes", "No notes written yet", "Notes you write beside the page are kept here."], ["highlights", "file", "Highlights", "Nothing highlighted yet", "Lines you highlight in the notes are kept here."]] as const;
  const at = TABS.find(([k]) => k === show) ?? TABS[0], list = rows[at[0]];
  return (
    <>
      <PageHead icon="bookmark" title="Saved Work" text="Everything you kept, and everything to try again." />
      <Tabs label="Saved Work" at={at[0]} items={TABS.map(([key, icon, label]) => ({ key, icon, label, count: rows[key].length, href: key === "marks" ? "/bookmarks" : `/bookmarks?show=${key}` }))} />
      <section key={at[0]} className="card" aria-label={at[2]}>
        {at[0] === "mistakes" && list.length > 0 && <div className="row-between"><p className="facts">{`${plural(list.length, "question")} to get right`}</p><div className="title-side"><Link className="btn-ghost" href="/qbank/review/retry?mode=practice">Retry in Practice mode</Link><Link className="btn" href="/qbank/review/retry?mode=tutor">Retry in Tutor mode</Link></div></div>}
        {list.length === 0 ? <Blank icon={at[1]} title={at[3]}>{at[4]}</Blank> : <ul className="lines">{list.map((r) => <li key={r.id}><Icon name={r.icon} size={20} /><span className="grow">{r.href ? <Link className="cover" href={r.href} prefetch={false}><b>{r.title}</b></Link> : <b>{r.title}</b>}<small>{r.where}</small></span>{r.end}</li>)}</ul>}
      </section>
    </>);
}

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Crumbs, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { removeBookmark } from "@/lib/student/actions";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { studentPools } from "@/lib/student/start";
import { pktDay } from "@/lib/time";

type Row = { id: string; icon: IconName; href: string | null; title: string; where: string; end?: ReactNode };
const cut = (s: string) => (s.length > 130 ? `${s.slice(0, 130)}…` : s);

/** Saved Work: the four drawn tiles, and the list of the chosen one under them. */
export default async function SavedWork({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const v = await requireViewer(), sb = await createClient(), show = (await searchParams).show;
  const [cat, pools, { data: marks }, { data: own }, { data: lines }] = await Promise.all([ // RLS: this student's own rows only
    getCatalog(), studentPools(v.id),
    sb.from("bookmarks").select("target_type,target_id").order("created_at", { ascending: false }).limit(300),
    sb.from("own_notes").select("id,topic_id,body,updated_at").order("updated_at", { ascending: false }).limit(300),
    sb.from("highlights").select("id,note_id,chapter_id,selected_text,created_at").order("created_at", { ascending: false }).limit(300),
  ]);
  const ids = (t: string) => (marks ?? []).filter((m) => m.target_type === t).map((m) => m.target_id as string), wrong = [...pools.wrong].slice(0, 300), ask = [...new Set([...ids("mcq"), ...wrong])];
  const { data: found } = ask.length ? await sb.from("mcqs").select("id,public_id,stem,topic_id").in("id", ask) : { data: [] }; // RLS: only what the plan can read
  const mcq = new Map((found ?? []).filter((m) => placeOf(cat, m.topic_id)).map((m) => [m.id as string, m]));
  const line = (id: string | null) => { const p = placeOf(cat, id); return p ? `${p.topic.title}, ${p.subject.title}` : ""; };
  const question = (id: string, end?: ReactNode): Row[] => { const m = mcq.get(id); return m ? [{ id, icon: "checkfile", href: `/qbank/start?mcq=${id}&mode=tutor`, title: cut(m.stem), where: `${m.public_id}, ${line(m.topic_id)}`, end }] : []; };
  const file = (id: string, chapter: boolean) => cat.notes.find((x) => x.id === id && (x.kind === "textbook") === chapter);
  const open = (n: NonNullable<ReturnType<typeof file>>) => (n.kind === "textbook" ? `/read/chapter/${n.id}?topic=${n.topic_id}` : `/read/note/${n.id}`);
  const drop = (type: string, id: string, t: string) => <form action={removeBookmark} className="over"><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><button className="link-btn" aria-label={`Remove bookmark: ${t}`}>Remove</button></form>;
  const rows = {
    marks: (marks ?? []).flatMap((m): Row[] => { const id = m.target_id as string; if (m.target_type === "mcq") return question(id, drop("mcq", id, "question")); const n = file(id, m.target_type === "chapter"); return n ? [{ id, icon: n.kind === "textbook" ? "book" : "file", href: open(n), title: n.title, where: line(n.topic_id), end: drop(m.target_type, id, n.title) }] : []; }),
    mistakes: wrong.flatMap((id) => question(id)),
    notes: (own ?? []).map((n): Row => { const f = cat.notes.find((x) => x.topic_id === n.topic_id && !x.locked); return { id: n.id, icon: "pen", href: f ? open(f) : `/topic/${n.topic_id}`, title: cut(n.body), where: [line(n.topic_id), pktDay(n.updated_at)].filter(Boolean).join(", ") }; }),
    highlights: (lines ?? []).map((h): Row => { const n = file(h.note_id ?? h.chapter_id, !!h.chapter_id); return { id: h.id, icon: "pen", href: n ? open(n) : null, title: cut(h.selected_text), where: [n?.title, pktDay(h.created_at)].filter(Boolean).join(", ") }; }),
  };
  const TILES = [["marks", "bookmark", "Bookmarks", "item", "Save a note or a question and it waits for you here."], ["mistakes", "alert", "Mistake Book", "question", "A question you answer wrongly waits here until you get it right."], ["notes", "pen", "My notes", "note", "Notes you write beside the page are kept here."], ["highlights", "file", "Highlights", "highlight", "Lines you highlight in the notes are kept here."]] as const;
  const at = TILES.find(([k]) => k === show) ?? TILES[0], list = rows[at[0]];
  return (
    <>
      <Crumbs items={[["Saved Work"]]} />
      <div className="page-title-row"><span className="mini big"><Icon name="bookmark" size={28} /></span><div><h1>Saved Work</h1><p>Everything you kept, and everything to try again.</p></div></div>
      <nav className="saved-tiles" aria-label="Saved Work">{TILES.map(([k, i, t, one]) => <Link key={k} href={k === "marks" ? "/bookmarks" : `/bookmarks?show=${k}`} scroll={false} aria-current={k === at[0] ? "page" : undefined}><span className="mini big"><Icon name={i} size={26} /></span><span><b>{t}</b><small>{rows[k].length ? plural(rows[k].length, one) : "None yet"}</small></span></Link>)}</nav>
      <section className="card" aria-label={at[2]}>
        <div className="card-head"><h2 className="grow">{at[2]}</h2>{at[0] === "mistakes" && list.length > 0 && <div className="title-side"><Link className="btn-ghost" href="/qbank/review/retry?mode=practice">Practice mode</Link><Link className="btn-navy" href="/qbank/review/retry?mode=tutor">{`Retry ${plural(list.length, "question")} in Tutor mode`}</Link></div>}</div>
        {list.length === 0 ? <p className="none">{at[4]}</p> : <ul className="lines">{list.map((r) => <li key={r.id}><Icon name={r.icon} size={20} /><span className="grow">{r.href ? <Link className="cover" href={r.href} prefetch={false}><b>{r.title}</b></Link> : <b>{r.title}</b>}<small>{r.where}</small></span>{r.end}</li>)}</ul>}
      </section>
    </>);
}

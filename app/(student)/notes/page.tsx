import Link from "next/link";
import { LockedLink } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";

type Item = { kind: string; id: string; title: string; topic_id: string | null; locked: boolean };
const TABS = [["textbook", "Textbook notes"], ["lecture", "Lecture notes"], ["revision", "Revision notes"]] as const;

export default async function NotesTab({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const sp = await searchParams;
  const kind = TABS.find((t) => t[0] === sp.kind)?.[0] ?? "lecture";
  const sb = await createClient();
  const [cat, { data }] = await Promise.all([getCatalog(), sb.rpc("notes_catalog")]);
  const items = ((data ?? []) as Item[]).filter((i) => i.kind === kind);
  const topic = (tid: string | null) => cat.topics.find((t) => t.id === tid);
  const label = (tid: string | null) => { const t = topic(tid); if (!t) return "General revision"; const s = cat.subjects.find((x) => x.id === t.subject_id)!, m = cat.modules.find((x) => x.id === s.module_id)!, b = cat.blocks.find((x) => x.id === m.block_id)!; return `${b.title} › ${m.title} › ${s.title} › ${t.title}`; };
  const sorted = [...items].sort((a, b) => label(a.topic_id).localeCompare(label(b.topic_id)));
  return (
    <>
      <h1>Notes</h1>
      <nav className="tabs" aria-label="Kinds of notes" style={{ marginTop: 12 }}>
        {TABS.map(([k, l]) => <Link key={k} href={`/notes?kind=${k}`} aria-current={k === kind ? "page" : undefined}>{l}</Link>)}
      </nav>
      <section className="card">
        {sorted.length === 0 ? <div className="empty">{kind === "textbook" ? "Textbook notes" : kind === "lecture" ? "Lecture notes" : "Revision notes"} are coming soon.</div> : (
          <ul className="list">{sorted.map((i) => (
            <li key={`${i.id}-${i.topic_id}`} className="row-link">
              <span>{i.locked ? i.title : <Link href={i.kind === "textbook" ? `/read/chapter/${i.id}?topic=${i.topic_id}` : `/read/note/${i.id}`}><b>{i.title}</b></Link>}<br /><span className="muted">{label(i.topic_id)}</span></span>
              {i.locked ? <LockedLink /> : <span className="status-pill pill-new">Open</span>}
            </li>))}</ul>)}
      </section>
    </>
  );
}

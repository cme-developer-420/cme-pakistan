import Link from "next/link";
import { Empty } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { removeBookmark } from "@/lib/student/actions";
import { getCatalog, placeOf } from "@/lib/student/catalog";

type Row = { id: string; href: string; title: string; where: string };

export default async function Bookmarks() {
  const sb = await createClient();
  const [cat, { data: marks }] = await Promise.all([getCatalog(), sb.from("bookmarks").select("target_type,target_id").order("created_at", { ascending: false }).limit(300)]);
  const ids = (t: string) => (marks ?? []).filter((m) => m.target_type === t).map((m) => m.target_id as string);
  const { data: mcqs } = ids("mcq").length ? await sb.from("mcqs").select("id,public_id,stem,topic_id").in("id", ids("mcq")) : { data: [] }; // RLS: only what the plan can read
  const line = (tid: string | null) => { const p = placeOf(cat, tid); return p ? `${p.topic.title}, ${p.subject.title}` : ""; };
  const notes = (type: "note" | "chapter"): Row[] => ids(type).flatMap((id) => {
    const n = cat.notes.find((x) => x.id === id && (x.kind === "textbook") === (type === "chapter"));
    return n ? [{ id, title: n.title, where: line(n.topic_id), href: type === "chapter" ? `/read/chapter/${id}?topic=${n.topic_id}` : `/read/note/${id}` }] : [];
  });
  const groups: [string, string, Row[]][] = [
    ["mcq", "MCQs", (mcqs ?? []).filter((m) => placeOf(cat, m.topic_id)).map((m) => ({ id: m.id, title: m.stem.length > 110 ? `${m.stem.slice(0, 110)}…` : m.stem, where: `${m.public_id}, ${line(m.topic_id)}`, href: `/qbank/start?mcq=${m.id}&mode=tutor` }))],
    ["note", "Lecture and revision notes", notes("note")],
    ["chapter", "Textbook notes", notes("chapter")],
  ];
  const some = groups.filter(([, , r]) => r.length);
  return (
    <>
      <h1>Bookmarks</h1>
      <div style={{ marginTop: 20 }}>
        {some.length === 0 && <Empty icon="bookmark" title="Nothing saved yet" href="/browse" action="Open a topic">Use Save on a note, or Bookmark on a question, and it waits for you here.</Empty>}
        {some.map(([type, title, rows]) => (
          <section key={type} className="contents" aria-label={title}>
            <h3>{title}</h3>
            {rows.map((r) => (
              <div key={r.id} className="contents-row">
                <span className="grow"><Link className="cover" href={r.href}><b>{r.title}</b></Link><small>{r.where}</small></span>
                <form action={removeBookmark} className="over"><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={r.id} /><button className="btn-ghost" aria-label={`Remove bookmark: ${r.title}`}>Remove</button></form>
              </div>))}
          </section>))}
      </div>
    </>
  );
}

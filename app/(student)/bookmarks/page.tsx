import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { toggleBookmark } from "@/lib/student/actions";

export default async function Bookmarks() {
  const sb = await createClient();
  const { data: marks } = await sb.from("bookmarks").select("id,target_type,target_id").order("created_at", { ascending: false }).limit(300);
  const ids = (t: string) => (marks ?? []).filter((m) => m.target_type === t).map((m) => m.target_id);
  const [mcqs, notes, chapters] = await Promise.all([
    ids("mcq").length ? sb.from("mcqs").select("id,public_id,stem,topic_id").in("id", ids("mcq")) : { data: [] },
    ids("note").length ? sb.from("notes").select("id,title").in("id", ids("note")) : { data: [] },
    ids("chapter").length ? sb.from("textbook_chapters").select("id,title").in("id", ids("chapter")) : { data: [] },
  ]);
  const rowOf = (type: string, id: string, label: React.ReactNode) => (
    <li key={id} className="row-link"><span>{label}</span>
      <form action={toggleBookmark}><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><button className="btn-ghost">Remove</button></form></li>);
  const empty = !(mcqs.data?.length || notes.data?.length || chapters.data?.length);
  return (
    <>
      <h1>Bookmarks</h1>
      {empty ? <div className="card empty" style={{ marginTop: 16 }}>Nothing bookmarked yet. Tap Bookmark on a note or an MCQ to keep it here.</div> : (
        <div className="stack" style={{ marginTop: 16 }}>
          {!!mcqs.data?.length && <section className="card"><h2 style={{ fontSize: 20 }}>MCQs</h2><ul className="list">{mcqs.data.map((m) => rowOf("mcq", m.id, <><b>{m.public_id}</b> — {m.stem.slice(0, 90)} <Link href={`/qbank/start?mcq=${m.id}&mode=practice`}>Practise</Link></>))}</ul></section>}
          {!!notes.data?.length && <section className="card"><h2 style={{ fontSize: 20 }}>Notes</h2><ul className="list">{notes.data.map((n) => rowOf("note", n.id, <Link href={`/read/note/${n.id}`}><b>{n.title}</b></Link>))}</ul></section>}
          {!!chapters.data?.length && <section className="card"><h2 style={{ fontSize: 20 }}>Textbook notes</h2><ul className="list">{chapters.data.map((n) => rowOf("chapter", n.id, <b>{n.title}</b>))}</ul></section>}
        </div>)}
    </>
  );
}

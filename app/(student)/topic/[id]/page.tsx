import Link from "next/link";
import { notFound } from "next/navigation";
import { LockedLink } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { setNotesDone, toggleBookmark } from "@/lib/student/actions";

type Res = { kind: string; id: string; title: string; locked: boolean };

export default async function TopicHub({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const viewer = await requireViewer();
  const sb = await createClient();
  const [cat, rows, res, open, marks] = await Promise.all([
    getCatalog(), getProgressRows(), sb.rpc("topic_resources", { p_topic: id }),
    sb.from("mcqs").select("id", { count: "exact", head: true }).eq("topic_id", id), // RLS: only what this plan may read
    sb.from("bookmarks").select("target_id"),
  ]);
  const topic = cat.topics.find((t) => t.id === id);
  if (!topic) notFound();
  const subject = cat.subjects.find((s) => s.id === topic.subject_id)!, mod = cat.modules.find((m) => m.id === subject.module_id)!, block = cat.blocks.find((b) => b.id === mod.block_id)!;
  const c = cat.countOf(id), state = topicState(cat, rows, id), pr = rows.get(id);
  const resources = (res.data ?? []) as Res[];
  const lectures = resources.filter((r) => r.kind === "lecture"), textbooks = resources.filter((r) => r.kind === "textbook"), revision = resources.filter((r) => r.kind === "revision");
  const marked = new Set((marks.data ?? []).map((m) => m.target_id));
  const accessibleMcqs = open.count ?? 0;
  const canMarkNotes = resources.some((r) => !r.locked);

  const list = (items: Res[], type: "note" | "chapter", empty: string) => items.length === 0 ? <p className="muted">{empty}</p> : (
    <ul className="list">{items.map((r) => (
      <li key={r.id} className="row-link">
        {r.locked ? <span>{r.title}</span> : <Link href={type === "note" ? `/read/note/${r.id}` : `/read/chapter/${r.id}?topic=${id}`}><b>{r.title}</b></Link>}
        <span className="inline-form">
          {r.locked ? <LockedLink /> : (
            <form action={toggleBookmark}><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={`/topic/${id}`} />
              <button className="btn-ghost" aria-pressed={marked.has(r.id)}>{marked.has(r.id) ? "Bookmarked" : "Bookmark"}</button></form>)}
        </span>
      </li>))}</ul>);

  return (
    <>
      <p className="crumbs"><Link href="/browse">Curriculum</Link> › <Link href={`/browse/${block.id}?module=${mod.id}&subject=${subject.id}`}>{block.title} › {mod.title} › {subject.title}</Link></p>
      <div className="page-head"><h1>{topic.title}</h1>
        <span className={`status-pill ${state === "done" ? "pill-done" : state === "in_progress" ? "pill-prog" : "pill-new"}`}>{state === "done" ? "Topic done" : state === "in_progress" ? "In progress" : "Not started"}</span></div>
      <div className="stack">
        {topic.learning_objectives.length > 0 && (
          <section className="card"><h2 style={{ fontSize: 20 }}>Learning objectives</h2><ul>{topic.learning_objectives.map((o) => <li key={o}>{o}</li>)}</ul></section>)}
        <section className="card">
          <h2 style={{ fontSize: 20 }}>MCQs</h2>
          {c.mcqs === 0 ? <p className="muted">MCQs for this topic are coming soon.</p> : (<>
            <p>{c.mcqs} MCQs{viewer.plan === "free" && ` · ${accessibleMcqs} in your free preview`}{pr ? ` · you have tried ${pr.mcqs_attempted}` : ""}</p>
            {accessibleMcqs > 0 ? (
              <div className="inline-form"><Link className="btn-link" href={`/qbank/start?topic=${id}&mode=tutor`}>Tutor mode</Link><Link className="btn-link ghost" href={`/qbank/start?topic=${id}&mode=practice`}>Practice mode</Link></div>
            ) : <LockedLink label="Full MCQ bank — see plans" />}
            {viewer.plan === "free" && accessibleMcqs > 0 && accessibleMcqs < c.mcqs && <p className="muted" style={{ marginTop: 8 }}><LockedLink label={`${c.mcqs - accessibleMcqs} more MCQs`} /></p>}
          </>)}
        </section>
        <section className="card"><h2 style={{ fontSize: 20 }}>Lecture notes</h2>{list(lectures, "note", "Lecture notes are coming soon.")}</section>
        <section className="card"><h2 style={{ fontSize: 20 }}>Textbook notes</h2>{list(textbooks, "chapter", "Textbook notes for this topic are coming soon.")}</section>
        {revision.length > 0 && <section className="card"><h2 style={{ fontSize: 20 }}>Revision notes</h2>{list(revision, "note", "")}</section>}
        {canMarkNotes && (
          <form action={setNotesDone} className="card inline-form"><input type="hidden" name="topic" value={id} /><input type="hidden" name="done" value={pr?.notes_done ? "0" : "1"} />
            <button className={pr?.notes_done ? "btn-ghost" : "btn-primary"} style={{ padding: "0 20px" }}>{pr?.notes_done ? "Notes marked done — undo" : "Mark notes as done"}</button>
            <span className="muted">A topic is complete when its notes and its MCQs are both done.</span></form>)}
      </div>
    </>
  );
}

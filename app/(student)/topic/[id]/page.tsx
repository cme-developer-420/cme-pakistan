import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Bar, LockedLink, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { setNotesDone, toggleBookmark } from "@/lib/student/actions";

type Res = { kind: string; id: string; title: string; locked: boolean };

const GROUPS = [
  { kind: "lecture", label: "Lecture notes", hint: "The lecture notes for this topic.", icon: "book", type: "note", empty: "Lecture notes are coming soon." },
  { kind: "textbook", label: "Textbook notes", hint: "Only the pages of the textbook chapter that cover this topic.", icon: "library", type: "chapter", empty: "Textbook notes for this topic are coming soon." },
  { kind: "revision", label: "Revision notes", hint: "Short, exam-focused notes.", icon: "pen", type: "note", empty: "" },
] as const;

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
  const marked = new Set((marks.data ?? []).map((m) => m.target_id));
  const accessibleMcqs = open.count ?? 0;
  const canMarkNotes = resources.some((r) => !r.locked);
  const st = subjectStyle(subject.title);
  const hasNotes = c.lectures + c.textbooks > 0;
  const tried = pr?.mcqs_attempted ?? 0;
  const completion = [hasNotes && !!pr?.notes_done, c.mcqs > 0 && !!pr?.mcqs_done].filter(Boolean).length;
  const parts = (hasNotes ? 1 : 0) + (c.mcqs > 0 ? 1 : 0);

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/browse">Curriculum</Link><span className="sep">›</span>
        <Link href={`/browse/${block.id}`}>{block.title}</Link><span className="sep">›</span>
        <Link href={`/browse/${block.id}?module=${mod.id}`}>{mod.title}</Link><span className="sep">›</span>
        <Link href={`/browse/${block.id}?module=${mod.id}&subject=${subject.id}`}>{subject.title}</Link><span className="sep">›</span>
        <b>Topic</b>
      </nav>
      <div className="topic-head">
        <span className="icon-tile" style={{ background: st.tint, color: st.color }}><Icon name={st.icon} size={26} /></span>
        <div><h1>{topic.title}</h1><p>{subject.title} · {mod.title}</p></div>
        <span className={`status-pill ${state === "done" ? "pill-done" : state === "in_progress" ? "pill-prog" : "pill-new"}`}>{state === "done" ? "Topic done" : state === "in_progress" ? "In progress" : "Not started"}</span>
      </div>

      <div className="grid-topic">
        <div>
          <section className="card" aria-label="Notes">
            <h2 style={{ marginBottom: 8 }}>Notes</h2>
            {GROUPS.map((g) => {
              const items = resources.filter((r) => r.kind === g.kind);
              if (g.kind === "revision" && items.length === 0) return null;
              return (
                <div key={g.kind} className="res-group">
                  <h3><span className="icon-tile sm" style={{ background: "var(--blue-50)", color: "var(--blue-600)" }}><Icon name={g.icon} size={20} /></span><span>{g.label}<small>{g.hint}</small></span></h3>
                  {items.length === 0 ? <p className="muted small" style={{ margin: "4px 0 6px 52px" }}>{g.empty}</p> : (
                    <ul className="list" style={{ gap: 2 }}>{items.map((r) => (
                      <li key={r.id} className={`row-link${r.locked ? " locked" : ""}`}>
                        {r.locked
                          ? <span className="t"><Icon name="file" size={20} /><span>{r.title}</span></span>
                          : <Link className="t" href={g.type === "note" ? `/read/note/${r.id}` : `/read/chapter/${r.id}?topic=${id}`}><Icon name="file" size={20} /><b>{r.title}</b></Link>}
                        <span className="inline-form">
                          {r.locked ? <LockedLink /> : (<>
                            <form action={toggleBookmark}><input type="hidden" name="type" value={g.type} /><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={`/topic/${id}`} />
                              <button className="btn-ghost" aria-pressed={marked.has(r.id)} aria-label={marked.has(r.id) ? "Remove bookmark" : "Bookmark"} style={{ minHeight: 40, padding: "0 12px" }}><Icon name="bookmark" size={18} /></button></form>
                            <Link href={g.type === "note" ? `/read/note/${r.id}` : `/read/chapter/${r.id}?topic=${id}`} aria-label={`Open ${r.title}`} className="muted chev-link"><Icon name="chev" size={20} /></Link>
                          </>)}
                        </span>
                      </li>))}</ul>)}
                </div>);
            })}
          </section>
          {topic.learning_objectives.length > 0 && (
            <section className="card"><h2>Learning objectives</h2><ul style={{ margin: "10px 0 0", paddingLeft: 20, display: "grid", gap: 6 }}>{topic.learning_objectives.map((o) => <li key={o}>{o}</li>)}</ul></section>)}
        </div>

        <div>
          <section className="card" aria-label="Topic MCQs">
            <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 16 }}>
              <span className="icon-tile" style={{ background: "var(--blue-50)", color: "var(--blue-600)" }}><Icon name="list" /></span>
              <div><h2>Topic MCQs</h2><p className="muted" style={{ margin: 0 }}>{c.mcqs === 0 ? "Coming soon" : `${c.mcqs} questions${viewer.plan === "free" ? ` · ${accessibleMcqs} in your free preview` : ""}`}</p></div>
            </div>
            {c.mcqs > 0 && (accessibleMcqs > 0 ? (
              <div className="stack" style={{ gap: 10 }}>
                <Link className="btn-link block" href={`/qbank/start?topic=${id}&mode=tutor`}>Start in Tutor mode</Link>
                <Link className="btn-link ghost block" href={`/qbank/start?topic=${id}&mode=practice`}>Practice mode (answers at the end)</Link>
                {viewer.plan === "free" && accessibleMcqs < c.mcqs && <p className="muted small" style={{ margin: 0 }}><LockedLink label={`${c.mcqs - accessibleMcqs} more MCQs`} /></p>}
              </div>
            ) : <LockedLink label="Full MCQ bank — see plans" />)}
            {c.mcqs > 0 && <p className="muted small" style={{ margin: "12px 0 0" }}>You have tried {tried} of {c.mcqs}.</p>}
          </section>

          <section className="card" aria-label="Completion">
            <h2>Completion</h2>
            <div style={{ marginTop: 12 }}><Bar pct={parts ? Math.round((completion / parts) * 100) : 0} /></div>
            <ul className="checks">
              <li className={pr?.notes_done ? "on" : ""}><i>{pr?.notes_done && <Icon name="check" size={13} />}</i>{hasNotes ? (pr?.notes_done ? "Notes done" : "Notes to do") : "Notes coming soon"}</li>
              <li className={pr?.mcqs_done ? "on" : ""}><i>{pr?.mcqs_done && <Icon name="check" size={13} />}</i>{c.mcqs > 0 ? (pr?.mcqs_done ? "MCQs done" : "MCQs to do") : "MCQs coming soon"}</li>
            </ul>
            {canMarkNotes && (
              <form action={setNotesDone}><input type="hidden" name="topic" value={id} /><input type="hidden" name="done" value={pr?.notes_done ? "0" : "1"} />
                <button className={pr?.notes_done ? "btn-ghost" : "btn-primary"} style={{ width: "100%" }}>{pr?.notes_done ? "Notes marked done — undo" : "Mark notes as done"}</button></form>)}
            <p className="muted small" style={{ margin: "12px 0 0" }}>A topic is complete when its notes and its MCQs are both done.</p>
          </section>
        </div>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { BookmarkButton } from "@/components/BookmarkButton";
import { Icon } from "@/components/Icon";
import { PlateFigure } from "@/components/Plate";
import { Bar, LockedLink, StatePill, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { countLine, getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";
import { notesMeta } from "@/lib/student/reader";
import { setNotesDone } from "@/lib/student/actions";

const GROUPS = [["lecture", "Lecture notes"], ["textbook", "Textbook notes"], ["revision", "Revision notes"]] as const;

export default async function TopicHub({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const viewer = await requireViewer();
  const sb = await createClient();
  const [cat, rows, open, marks] = await Promise.all([
    getCatalog(), getProgressRows(),
    sb.from("mcqs").select("id", { count: "exact", head: true }).eq("topic_id", id), // RLS: only what this plan may read
    sb.from("bookmarks").select("target_id"),
  ]);
  const place = placeOf(cat, id);
  if (!place) notFound();
  const { topic, subject, mod, block } = place;
  const c = cat.countOf(id), pr = rows.get(id);
  const notes = cat.notes.filter((n) => n.topic_id === id);
  const pages = await notesMeta(notes);
  const marked = new Set((marks.data ?? []).map((m) => m.target_id));
  const canOpen = (open.count ?? 0) > 0;
  const st = subjectStyle(subject.title);
  const hasNotes = c.lectures + c.textbooks > 0;
  const tried = pr?.mcqs_attempted ?? 0;

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/browse">Curriculum</Link><Icon name="chev" size={13} />
        <Link href={`/browse/${block.id}?module=${mod.id}`}>{block.title}, {mod.title}</Link><Icon name="chev" size={13} />
        <Link href={`/browse/${block.id}?module=${mod.id}&subject=${subject.id}`} style={{ color: st.color }}>{subject.title}</Link>
      </nav>
      <section className="hero slim" aria-label={topic.title}>
        <PlateFigure of={subject.title} />
        <small>{mod.title}, {subject.title}</small>
        <h1>{topic.title}</h1>
        <div className="hero-meta"><StatePill state={topicState(cat, rows, id)} />{tried > 0 && c.mcqs > 0 && <div className="hero-progress" style={{ margin: 0, flex: "0 1 240px" }}><Bar pct={Math.min(100, Math.round((tried / c.mcqs) * 100))} /></div>}{countLine(c) && <small>{countLine(c)}</small>}</div>
      </section>

      <div className="grid-topic">
        <div>
          {topic.learning_objectives.length > 0 && (
            <section className="callout" style={{ marginTop: 0 }}><h2>After this topic you should be able to</h2><ul>{topic.learning_objectives.map((o) => <li key={o}>{o}</li>)}</ul></section>)}
          {GROUPS.map(([kind, label]) => {
            const items = notes.filter((n) => n.kind === kind);
            if (!items.length) return null;
            return (
              <section key={kind} className="contents" aria-label={label}>
                <h3>{label}</h3>
                {items.map((r) => (
                  <div key={r.id} className="contents-row">
                    <Icon name={kind === "textbook" ? "library" : "book"} size={20} />
                    <span className="grow">
                      {r.locked ? <b className="muted">{r.title}</b> : <Link className="cover" href={r.kind === "textbook" ? `/read/chapter/${r.id}?topic=${id}` : `/read/note/${r.id}`}><b>{r.title}</b></Link>}
                      {pages.get(r) && <small>{pages.get(r)}</small>}
                    </span>
                    <span className="over">{r.locked ? <LockedLink /> : <BookmarkButton type={r.kind === "textbook" ? "chapter" : "note"} id={r.id} back={`/topic/${id}`} saved={marked.has(r.id)} />}</span>
                  </div>))}
              </section>);
          })}
          {notes.length === 0 && <p className="muted" style={{ margin: 0 }}>The notes of this topic open here when they are published.</p>}
        </div>

        <aside className="card" aria-label="MCQs and completion">
          <h2>{c.mcqs ? plural(c.mcqs, "MCQ") : "MCQs"}</h2>
          <p className="muted" style={{ margin: "4px 0 16px" }}>{c.mcqs === 0 ? "They open here when they are published." : tried > 0 ? `You have tried ${tried}.` : "Every option is explained."}</p>
          {c.mcqs > 0 && (canOpen ? (
            <div className="stack" style={{ gap: 8 }}>
              <Link className="btn-link block" href={`/qbank/start?topic=${id}&mode=tutor`}>Start in Tutor mode</Link>
              <Link className="btn-link ghost block" href={`/qbank/start?topic=${id}&mode=practice`}>Practice mode</Link>
              <p className="muted small" style={{ margin: "4px 0 0" }}>Tutor explains after each answer. Practice explains at the end.</p>
            </div>
          ) : <LockedLink label="On paid plans" />)}
          <div className="done-box">
            <ul className="checks">
              {([[hasNotes, pr?.notes_done, "Notes"], [c.mcqs > 0, pr?.mcqs_done, "MCQs"]] as const).filter(([has]) => has).map(([, done, l]) => (
                <li key={l} className={done ? "on" : ""}><i>{done && <Icon name="check" size={13} />}</i>{l} {done ? "done" : "to do"}</li>))}
            </ul>
            {notes.some((n) => !n.locked) && (
              <form action={setNotesDone}><input type="hidden" name="topic" value={id} /><input type="hidden" name="done" value={pr?.notes_done ? "0" : "1"} />
                <button className="btn-ghost" style={{ width: "100%" }}>{pr?.notes_done ? "Mark notes as not done" : "Mark notes as done"}</button></form>)}
            {!pr?.completed_at && viewer.plan !== "free" && <p className="muted small" style={{ margin: "10px 0 0" }}>The topic is complete when both are done.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}

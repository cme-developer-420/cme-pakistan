import Link from "next/link";
import { notFound } from "next/navigation";
import { BookmarkButton } from "@/components/BookmarkButton";
import { Icon } from "@/components/Icon";
import { Banner, Bar, Crumbs, LockedLink, StatePill, type IconName } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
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
  const hasNotes = c.lectures + c.textbooks > 0;
  const tried = pr?.mcqs_attempted ?? 0;

  return (
    <>
      <Crumbs items={[["Curriculum", "/browse"], [block.title, `/browse?block=${block.id}`], [mod.title, `/browse/${block.id}?module=${mod.id}`], [subject.title, `/browse/${block.id}?module=${mod.id}&subject=${subject.id}`], [topic.title]]} />
      <Banner title={topic.title} of={subject.title} text={`${mod.title}, ${subject.title}`} chips={[...(c.mcqs ? [["checkfile", plural(c.mcqs, "MCQ")] as [IconName, string]] : []), ...(c.notes ? [["file", plural(c.notes, "note")] as [IconName, string]] : [])]} />

      <div className="split wide-left">
        <div className="stack">
          {topic.learning_objectives.length > 0 && (
            <section className="callout"><h2>After this topic you should be able to</h2><ul>{topic.learning_objectives.map((o) => <li key={o}>{o}</li>)}</ul></section>)}
          {GROUPS.map(([kind, label]) => {
            const items = notes.filter((n) => n.kind === kind);
            if (!items.length) return null;
            return (
              <section key={kind} className="card" aria-label={label}>
                <h2>{label}</h2><ul className="lines">
                {items.map((r) => (
                  <li key={r.id}>
                    <Icon name={kind === "textbook" ? "book" : "file"} size={20} />
                    <span className="grow">
                      {r.locked ? <b className="muted">{r.title}</b> : <Link className="cover" href={r.kind === "textbook" ? `/read/chapter/${r.id}?topic=${id}` : `/read/note/${r.id}`}><b>{r.title}</b></Link>}
                      {pages.get(r) && <small>{pages.get(r)}</small>}
                    </span>
                    <span className="over">{r.locked ? <LockedLink /> : <BookmarkButton type={r.kind === "textbook" ? "chapter" : "note"} id={r.id} back={`/topic/${id}`} saved={marked.has(r.id)} />}</span>
                  </li>))}</ul>
              </section>);
          })}
          {notes.length === 0 && <p className="none boxed">No notes are published for this topic.</p>}
        </div>

        <aside className="card" aria-label="MCQs and completion">
          <div className="card-head"><h2 className="grow">{c.mcqs ? plural(c.mcqs, "MCQ") : "MCQs"}</h2><StatePill state={topicState(cat, rows, id)} /></div>
          {tried > 0 && c.mcqs > 0 && <Bar pct={Math.min(100, Math.round((tried / c.mcqs) * 100))} />}
          <p className="muted" style={{ margin: "4px 0 16px" }}>{c.mcqs === 0 ? "No MCQs are published for this topic." : tried > 0 ? `You have tried ${tried}.` : "Every option is explained."}</p>
          {c.mcqs > 0 && (canOpen ? (
            <div className="stack" style={{ gap: 8 }}>
              <Link className="btn block" href={`/qbank/start?topic=${id}&mode=tutor`}>Start in Tutor mode</Link>
              <Link className="btn-ghost block" href={`/qbank/start?topic=${id}&mode=practice`}>Practice mode</Link>
              <p className="muted small" style={{ margin: "4px 0 0" }}>Tutor explains after each answer. Practice explains at the end.</p>
            </div>
          ) : <LockedLink label="On paid plans" />)}
          <div className="done-box">
            <ul className="checks">
              {([[hasNotes, pr?.notes_done, "Notes"], [c.mcqs > 0, pr?.mcqs_done, "MCQs"]] as const).filter(([has]) => has).map(([, done, l]) => (
                <li key={l} className={done ? "on" : ""}><i>{done && <Icon name="check" size={13} />}</i>{`${l} ${done ? "done" : "to do"}`}</li>))}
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

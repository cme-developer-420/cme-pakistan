import Link from "@/components/Link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { NOTE_KIND, plural, type NoteKind } from "@/lib/student/catalog";
import { ObjectivesEditor, TopicEditor } from "./NodeForms";

type Node = { id: string; title: string; position: number; status: string };
type Topic = Node & { learning_objectives: string[] };
type Subject = Node & { topics: Topic[] };
type Module = Node & { subjects: Subject[] };
type Block = Node & { modules: Module[] };
type Year = Node & { blocks: Block[] };
type Note = { id: string; title: string; kind: NoteKind; status: string; topic_id: string };
const KINDS = Object.entries(NOTE_KIND) as [NoteKind, string][];

/** The whole curriculum. Year, blocks, modules and subjects are fixed: no form for them, and no action either. Every topic says which notes it has; opening it is where a topic and its notes are managed. */
export default async function StructurePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const viewer = await requireAdmin(["author", "reviewer", "superadmin"]), at = (await searchParams).topic;
  const canEdit = viewer.role === "author" || viewer.role === "superadmin", db = createAdminClient();
  const [{ data }, { data: rows }] = await Promise.all([
    db.from("years").select("id,title,position,status, blocks(id,title,position,status, modules(id,title,position,status, subjects(id,title,position,status, topics(id,title,position,status,learning_objectives))))").order("position"),
    db.from("notes").select("id,title,kind,status,topic_id").neq("status", "removed").order("title").limit(5000),
  ]);
  const byPos = <T extends Node>(a: T[]) => [...a].sort((x, y) => x.position - y.position || x.title.localeCompare(y.title));
  const notes = (rows ?? []) as Note[], of = (t: Topic, k?: NoteKind) => notes.filter((n) => n.topic_id === t.id && (!k || n.kind === k));
  const hidden = (n: Node) => n.status === "hidden" && <span className="status-pill hidden">Hidden</span>;
  const tally = (ts: Topic[]) => { const none = ts.filter((t) => !of(t).length).length; return <span className="muted">{ts.length === 0 ? "No topics yet" : `${plural(ts.length, "topic")}: ${KINDS.map(([k, l]) => `${ts.filter((t) => of(t, k).length).length} with ${l}`).join(", ")}${none ? `, ${none} with no notes` : ""}`}</span>; };
  /** Published, on its way, or missing. */
  const badge = (t: Topic, [k, label]: (typeof KINDS)[number]) => { const mine = of(t, k), live = mine.some((n) => n.status === "published"); return <span key={k} className={`status-pill ${live ? "published" : mine.length ? "waiting_for_checking" : "none"}`}>{live ? label : mine.length ? `${label}: ${mine[0].status.replaceAll("_", " ")}` : `No ${label}`}</span>; };
  const inside = { topic: (t: Topic) => t.id === at, subject: (s: Subject) => s.topics.some((t) => t.id === at), module: (m: Module) => m.subjects.some((s) => inside.subject(s)), block: (b: Block) => b.modules.some((m) => inside.module(m)) };
  return (
    <div className="stack">
      <p className="muted">Blocks, modules and subjects are fixed. Open a subject to add a topic. Open a topic to rename, move, hide or delete it, and to add its notes, MCQs and flashcards. A topic that already has content is hidden, not deleted.</p>
      {byPos((data ?? []) as unknown as Year[]).map((y) => (
        <section key={y.id} className="card nodes">
          <h2>{y.title}</h2>
          {byPos(y.blocks).map((b) => (
            <details key={b.id} open={inside.block(b) || undefined}>
              <summary><b>{b.title}</b> {hidden(b)} {tally(b.modules.flatMap((m) => m.subjects.flatMap((s) => s.topics)))}</summary>
              {byPos(b.modules).map((m) => (
                <details key={m.id} open={inside.module(m) || undefined}>
                  <summary><b>{m.title}</b> {hidden(m)} {tally(m.subjects.flatMap((s) => s.topics))}</summary>
                  {byPos(m.subjects).map((s) => (
                    <details key={s.id} open={inside.subject(s) || undefined}>
                      <summary><b>{s.title}</b> {hidden(s)} {tally(s.topics)}</summary>
                      {byPos(s.topics).map((t, ti, ts) => (
                        <details key={t.id} id={`topic-${t.id}`} className="topic-node" open={inside.topic(t) || undefined}>
                          <summary><span>{t.title}</span> {hidden(t)} {KINDS.map((k) => badge(t, k))}</summary>
                          {canEdit && <TopicEditor key={t.id + t.title + t.status} id={t.id} title={t.title} status={t.status} first={ti === 0} last={ti === ts.length - 1} />}
                          <ul className="node-notes">{of(t).map((n) => <li key={n.id}><Link href={`/admin/content/notes/${n.id}`}><b>{n.title}</b></Link><span className="muted">{NOTE_KIND[n.kind]}</span><span className={`status-pill ${n.status}`}>{n.status.replaceAll("_", " ")}</span></li>)}</ul>
                          {canEdit && <div className="inline-form">{KINDS.map(([k, l]) => <Link key={k} className="btn-ghost" href={`/admin/content/notes/new?topic=${t.id}&kind=${k}`}>{`Add ${l}`}</Link>)}<Link className="btn-ghost" href={`/admin/content/mcqs/import?topic=${t.id}`}>Import MCQs from Word</Link><Link className="btn-ghost" href={`/admin/content/flashcards/new?topic=${t.id}`}>Add a flashcard</Link></div>}
                          {canEdit ? <ObjectivesEditor id={t.id} objectives={t.learning_objectives ?? []} /> : <ul>{(t.learning_objectives ?? []).map((o) => <li key={o}>{o}</li>)}</ul>}
                        </details>
                      ))}
                      {canEdit && <TopicEditor subject={s.id} />}
                    </details>
                  ))}
                </details>
              ))}
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}

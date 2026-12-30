import { SubmitButton } from "@/components/Form";
import { pktDay } from "@/lib/time";
import Link from "@/components/Link";
import { Empty } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { NOTE_KIND, type NoteKind } from "@/lib/student/catalog";
import { mustOpen, openedBy } from "@/lib/admin/publish";
import { approveBatch, publishAll } from "./actions";

type Item = { kind: string; id: string; title: string; topic: string; author: string | null; at: string; mine: boolean; what?: string; batch?: string | null };

const KIND: Record<string, string> = { mcq: "MCQ", mock: "Mock exam", edit: "Change", card: "Flashcard" };

export const maxDuration = 300; // "Publish all" with a few hundred items

export default async function CheckPage({ searchParams }: { searchParams: Promise<{ published?: string; sentback?: string; error?: string; skipped?: string; all?: string; not?: string; why?: string }> }) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const sp = await searchParams;
  const db = createAdminClient();
  const w = "waiting_for_checking";
  const [m, n, k, e, f, team] = await Promise.all([
    db.from("mcqs").select("id,public_id,stem,author_id,created_at,import_batch_id,topics(title)").eq("status", w).order("created_at").limit(1000),
    db.from("notes").select("id,title,kind,author_id,created_at,topics(title)").eq("status", w).order("created_at").limit(1000),
    db.from("mock_exams").select("id,title,author_id,created_at").eq("status", w).order("created_at").limit(1000),
    db.from("content_edits").select("id,target_kind,target_id,author_id,created_at").eq("status", w).order("created_at").limit(1000),
    db.from("flashcards").select("id,front,author_id,created_at,topics(title)").eq("status", w).order("created_at").limit(1000),
    db.from("profiles").select("id, display_name").neq("role", "student"),
  ]);
  const ids = (e.data ?? []).map((x) => x.target_id), [cn, cq] = ids.length ? await Promise.all([db.from("notes").select("id,title").in("id", ids), db.from("mcqs").select("id,public_id,stem").in("id", ids)]) : [{ data: [] }, { data: [] }];
  const changed = new Map([...(cn.data ?? []).map((x) => [x.id, x.title] as const), ...(cq.data ?? []).map((x) => [x.id, `${x.public_id ?? ""} ${x.stem.slice(0, 80)}`] as const)]);
  const name = Object.fromEntries((team.data ?? []).map((t) => [t.id, t.display_name]));
  const t = (x: unknown) => (x as { title: string } | null)?.title ?? "";
  const items: Item[] = [
    ...(m.data ?? []).map((x) => ({ kind: "mcq", id: x.id, title: `${x.stem.slice(0, 90)}`, topic: t(x.topics), author: name[x.author_id ?? ""], at: x.created_at, mine: x.author_id === me.id, batch: x.import_batch_id })),
    ...(n.data ?? []).map((x) => ({ kind: "note", what: NOTE_KIND[x.kind as NoteKind], id: x.id, title: `${x.title}`, topic: t(x.topics), author: name[x.author_id ?? ""], at: x.created_at, mine: x.author_id === me.id })),
    ...(k.data ?? []).map((x) => ({ kind: "mock", id: x.id, title: `${x.title}`, topic: "", author: name[x.author_id ?? ""], at: x.created_at, mine: x.author_id === me.id })),
    ...(f.data ?? []).map((x) => ({ kind: "card", id: x.id, title: x.front.slice(0, 90), topic: t(x.topics), author: name[x.author_id ?? ""], at: x.created_at, mine: x.author_id === me.id })),
    ...(e.data ?? []).map((x) => ({ kind: "edit", id: x.id, title: changed.get(x.target_id) ?? "A published question", what: x.target_kind === "note" ? "Change to notes" : "Change to a question", topic: "", author: name[x.author_id ?? ""], at: x.created_at, mine: x.author_id === me.id })),
  ];
  const batches = new Map<string, Item[]>();
  for (const i of items) if (i.batch) batches.set(i.batch, [...(batches.get(i.batch) ?? []), i]);
  const single = items.filter((i) => !i.batch);
  const mayPublish = items.filter((i) => me.role === "superadmin" || !i.mine), opened = await openedBy(me.id, mayPublish.map((i) => i.id)), need = mustOpen(mayPublish.length);
  const line = (i: Item) => <li key={i.id}><Link href={`/admin/check/mcq/${i.id}`}>{i.title}</Link>{opened.has(i.id) && <span className="status-ok"> Opened</span>}</li>;
  return (
    <>
      <div className="page-head"><h1>Check &amp; Publish</h1></div>
      {sp.published && <p className="status-ok">{`Published.${sp.skipped ? ` ${sp.skipped} skipped (${me.role === "superadmin" ? "" : "your own or "}not ready).` : ""}`}</p>}
      {sp.sentback && <p className="status-ok">Sent back to the author.</p>}
      {sp.all && <p className="status-ok">{`${sp.all} published.`}</p>}
      {sp.not && <p className="error" role="alert">{`${sp.not} could not be published and still wait. ${sp.why ?? ""}`}</p>}
      {sp.error && <p className="error" role="alert">{sp.error}</p>}
      <div className="stack">
        {mayPublish.length > 0 && (
          <form action={publishAll} className="card form">
            {mayPublish.map((i) => <input key={i.kind + i.id} type="hidden" name="item" value={`${i.kind}:${i.id}`} />)}
            <p className="muted">{opened.size >= need ? `You opened ${opened.size}. Everything below can go in one press.` : `Open at least ${need} of the ${mayPublish.length} waiting items first (opened ${opened.size}).`}{me.role !== "superadmin" && mayPublish.length < items.length ? " Your own items stay." : ""}</p>
            <div className="inline-form"><SubmitButton className="btn-primary" busy="Publishing…">{`Publish all (${mayPublish.length})`}</SubmitButton></div>
          </form>)}
        {[...batches.entries()].map(([b, list]) => (
          <section key={b} className="card">
            <h2>{`Imported batch, ${list.length} questions`}</h2>
            <p className="muted">Open a few questions first (at least 10%, minimum 3), then approve the batch.{me.role !== "superadmin" && " Your own questions are skipped."}</p>
            <ul className="list">{list.slice(0, 5).map(line)}</ul>
            {list.length > 5 && <details><summary>{`${list.length - 5} more`}</summary><ul className="list">{list.slice(5).map(line)}</ul></details>}
            <form action={approveBatch} style={{ marginTop: 8 }}><input type="hidden" name="batch" value={b} /><SubmitButton className="btn-primary" busy="Publishing…">Approve this batch</SubmitButton></form>
          </section>
        ))}
        {!items.length && <Empty icon="check" title="Nothing is waiting to be checked">New MCQs, notes, mock exams and flashcards appear here when an author sends them.</Empty>}
        {single.length > 0 && <div className="card table-wrap"><table className="t"><thead><tr><th>What</th><th>Kind</th><th>Topic</th><th>Author</th><th>Sent</th></tr></thead><tbody>
          {single.map((i) => (
            <tr key={i.kind + i.id}><td><Link href={`/admin/check/${i.kind}/${i.id}`}><b>{i.title}</b></Link>{i.mine && <span className="muted"> (yours)</span>}{opened.has(i.id) && <span className="status-ok"> Opened</span>}</td>
              <td>{i.what ?? KIND[i.kind]}</td><td>{i.topic}</td><td>{i.author ?? ""}</td><td>{pktDay(i.at)}</td></tr>
          ))}
        </tbody></table></div>}
      </div>
    </>
  );
}

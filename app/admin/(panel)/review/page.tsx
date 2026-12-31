import Link from "@/components/Link";
import { Empty } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { topicOptions } from "@/lib/admin/hierarchy";
import { createAdminClient } from "@/lib/supabase/admin";

const SHOWN = ["published", "waiting_for_checking"];

/** The content of one topic, to read and report on. Nothing on these screens changes content. */
export default async function ReviewContent({ searchParams }: { searchParams: Promise<{ topic?: string; sent?: string }> }) {
  const me = await requireAdmin(["student_review", "superadmin"]), sp = await searchParams, db = createAdminClient();
  const topics = await topicOptions(), topic = topics.find((t) => t.id === sp.topic)?.id;
  const [m, n, c] = topic ? await Promise.all([
    db.from("mcqs").select("id,public_id,stem").eq("topic_id", topic).in("status", SHOWN).order("created_at").limit(1000),
    db.from("notes").select("id,title,kind").eq("topic_id", topic).in("status", SHOWN).order("created_at").limit(100),
    db.from("flashcards").select("id,front").eq("topic_id", topic).in("status", SHOWN).order("created_at").limit(1000),
  ]) : [null, null, null];
  const groups = [
    ["Notes", "note", (n?.data ?? []).map((x) => ({ id: x.id, label: `${x.title} (${x.kind === "master" ? "Master" : "Revision"})` }))],
    ["MCQs", "mcq", (m?.data ?? []).map((x) => ({ id: x.id, label: `${x.public_id ?? "New"} ${x.stem.slice(0, 120)}` }))],
    ["Flashcards", "card", (c?.data ?? []).map((x) => ({ id: x.id, label: x.front.slice(0, 120) }))],
  ] as const;
  const ids = groups.flatMap((g) => g[2].map((x) => x.id)), mine = new Set<string>();
  for (let i = 0; i < ids.length; i += 150) for (const r of (await db.from("review_reports").select("item_id").eq("reviewer_id", me.id).in("item_id", ids.slice(i, i + 150))).data ?? []) mine.add(r.item_id);
  return (
    <div className="stack">
      <div className="page-head"><h1>Review content</h1></div>
      {sp.sent && <p className="status-ok" role="status">Your report was sent.</p>}
      <form className="card form" method="get">
        <label>Topic<select name="topic" defaultValue={topic ?? ""} required><option value="" disabled>Choose a topic</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        <div className="inline-form"><button className="btn-primary">Show</button></div>
      </form>
      {topic && !ids.length && <Empty icon="file" title="Nothing here yet">This topic has no notes, MCQs or flashcards to read.</Empty>}
      {groups.map(([title, kind, list]) => list.length > 0 && (
        <section key={kind} className="card"><h2>{`${title} (${list.length})`}</h2>
          <ul className="list">{list.map((x) => <li key={x.id}><Link href={`/admin/review/${kind}/${x.id}`}>{x.label}</Link>{mine.has(x.id) && <span className="status-ok"> Reported</span>}</li>)}</ul>
        </section>))}
    </div>
  );
}

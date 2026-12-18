import Link from "next/link";
import { LockedLink } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";

type Hit = { kind: string; id: string; title: string; topic_id: string | null; locked: boolean; snippet: string | null };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const sb = await createClient();
  const [cat, res] = await Promise.all([getCatalog(), q.length >= 2 ? sb.rpc("search_content", { q }) : Promise.resolve({ data: [] as Hit[] })]);
  const hits = (res.data ?? []) as Hit[];
  const where = (tid: string | null) => cat.topics.find((t) => t.id === tid)?.title ?? "";
  return (
    <>
      <h1>Search</h1>
      <form role="search" className="inline-form" style={{ margin: "12px 0" }}>
        <input name="q" defaultValue={q} placeholder="Search topics, terms and notes" aria-label="Search" autoFocus style={{ minHeight: 48, minWidth: 260, flex: 1, padding: "0 14px", border: "1px solid var(--border)", borderRadius: 10, fontSize: 16 }} />
        <button className="btn-primary" style={{ padding: "0 22px" }}>Search</button>
      </form>
      {q.length >= 2 && hits.length === 0 && <div className="card empty">Nothing found for “{q}”.</div>}
      {hits.length > 0 && (
        <section className="card"><ul className="list">{hits.map((h, i) => (
          <li key={h.kind + h.id + i} className="row-link">
            <span>
              {h.locked ? <b>{h.title}</b> : <Link href={h.kind === "topic" ? `/topic/${h.id}` : `/read/note/${h.id}`}><b>{h.title}</b></Link>}
              <br /><span className="muted">{h.kind === "topic" ? "Topic" : h.kind === "text" ? `In notes · ${where(h.topic_id)}` : `${h.kind} notes · ${where(h.topic_id)}`}</span>
              {h.snippet && <><br /><span>…{h.snippet}…</span></>}
            </span>
            {h.locked && <LockedLink />}
          </li>))}</ul></section>)}
    </>
  );
}

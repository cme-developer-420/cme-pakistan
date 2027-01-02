import Link from "@/components/Link";
import { Icon } from "@/components/Icon";
import { Empty, LockedLink, PageHead } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { countLine, getCatalog, getOpenTopics, NOTE_KIND, placeOf, plural } from "@/lib/student/catalog";

type Hit = { kind: string; id: string; title: string; topic_id: string | null; locked: boolean; snippet: string | null };
type Row = { key: string; href: string | null; title: string; where: string; snippet?: string | null };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 80);
  const [cat, open, res] = await Promise.all([getCatalog(), getOpenTopics(), q.length >= 2 ? (await createClient()).rpc("search_content", { q }) : { data: [] }]);
  // Only what the catalogue shows this student.
  const hits = ((res.data ?? []) as Hit[]).filter((h) => (h.kind === "topic" ? placeOf(cat, h.id) : cat.notes.some((n) => n.id === h.id)));
  // A name is found by its words: "Transport Across Cell Membrane" finds "Transport across the cell membrane", whatever the spaces, dashes and little words.
  const words = (s: string) => s.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w && !["a", "an", "the", "of", "and"].includes(w));
  const asked = words(q);
  const has = (s: string) => { if (q.length < 2) return false; const a = words(s).join(" "); return s.toLowerCase().includes(q.toLowerCase()) || (asked.length > 0 && asked.every((w) => a.includes(w))); };
  const line = (id: string | null) => { const p = placeOf(cat, id); return p ? `${p.topic.title}, ${p.subject.title}` : ""; };

  const curriculum: Row[] = [
    ...cat.blocks.filter((b) => has(b.title)).map((b) => ({ key: b.id, href: `/browse?block=${b.id}`, title: b.title, where: `Block with ${cat.modules.filter((m) => m.block_id === b.id).map((m) => m.title).join(" and ")}` })),
    ...cat.modules.filter((m) => has(m.title)).map((m) => ({ key: m.id, href: `/browse/${m.block_id}?module=${m.id}`, title: m.title, where: `Module in ${cat.blocks.find((b) => b.id === m.block_id)?.title ?? ""}` })),
    ...cat.subjects.filter((s) => has(s.title)).map((s) => { const m = cat.modules.find((x) => x.id === s.module_id)!; return { key: s.id, href: `/browse/${m.block_id}?module=${m.id}&subject=${s.id}`, title: s.title, where: `Subject in ${m.title}` }; }),
  ];
  // A note found by its title and by its text is one note: one row, with the line of text that was found.
  const found = hits.filter((h) => h.kind !== "topic");
  const notes: Row[] = [...new Set(found.map((h) => h.id))].map((id) => {
    const n = cat.notes.find((x) => x.id === id)!, text = found.find((h) => h.id === id && h.snippet);
    return { key: id, href: n.locked ? null : `/read/note/${id}`, title: n.title, where: [NOTE_KIND[n.kind], line(n.topic_id)].filter(Boolean).join(", "), snippet: text?.snippet };
  });
  // Topics by name first (the closest name on top), then the topics in which the words were found in notes.
  const rank = (s: string) => { const a = words(s).join(" "), b = asked.join(" "); return a === b ? 0 : a.startsWith(b) ? 1 : a.includes(b) ? 2 : 3; };
  const named = cat.topics.filter((t) => has(t.title)).sort((a, b) => rank(a.title) - rank(b.title));
  const topics = [...new Set([...named.map((t) => t.id), ...found.map((h) => h.topic_id)])].flatMap((id) => placeOf(cat, id) ?? []).slice(0, 20);
  const groups = [["Notes", notes], ["Modules and subjects", curriculum]] as const;
  const total = curriculum.length + topics.length + notes.length;
  return (
    <>
      <PageHead icon="search" title="Search" text="Modules, subjects, topics and the text inside the notes." />
      <form role="search" className="search page-search">
        <Icon name="search" size={18} />
        <input name="q" type="search" defaultValue={q} placeholder="Module, subject, topic or term" aria-label="Search" autoFocus={!q} />
        <button className="btn">Search</button>
      </form>
      {q.length === 1 && <p className="muted" role="status">Type at least 2 letters.</p>}
      {total > 0 && <p className="hit-count" role="status">{`${plural(total, "result")} for “${q}”`}</p>}
      {q.length < 2 && <div className="try">{["Anatomy", "Physiology", ...cat.modules.map((m) => m.title)].map((t) => <Link key={t} className="chip" href={`/search?q=${encodeURIComponent(t)}`}>{t}</Link>)}</div>}
      {q.length >= 2 && total === 0 && <Empty icon="search" title={`Nothing found for “${q}”`} href="/browse" action="Browse the curriculum">Check the spelling, or try a shorter word.</Empty>}
      {topics.length > 0 && (
        <section className="card" aria-label="Topics">
          <div className="card-head"><h2 className="grow">Topics</h2><span className="tag">{topics.length}</span></div>
          <ul className="lines topic-hits">
            {topics.map(({ topic, subject, mod }) => {
              const c = cat.countOf(topic.id), mine = cat.notes.filter((n) => n.topic_id === topic.id).sort((a) => (a.kind === "master" ? -1 : 1)), mcqsOpen = !open || open.has(topic.id);
              return (
                <li key={topic.id}>
                  <span className="grow"><Link href={`/topic/${topic.id}`}><b>{topic.title}</b></Link><small>{[`${subject.title}, ${mod.title}`, countLine(c)].filter(Boolean).join(", ")}</small></span>
                  <span className="hit-acts">
                    <Link className="btn" href={`/topic/${topic.id}`}>Open topic</Link>
                    {mine.map((n) => n.locked
                      ? <Link key={n.id} className="lock-chip" href="/plans"><Icon name="lock" size={14} /> {NOTE_KIND[n.kind]}</Link>
                      : <Link key={n.id} className="btn-ghost" href={`/read/note/${n.id}`} title={n.title}><Icon name={n.kind === "master" ? "book" : "file"} size={16} />{NOTE_KIND[n.kind]}</Link>)}
                    {c.mcqs > 0 && (mcqsOpen
                      ? <Link className="btn-ghost" href={`/qbank/start?topic=${topic.id}&mode=tutor`}><Icon name="checkfile" size={16} />{plural(c.mcqs, "MCQ")}</Link>
                      : <Link className="lock-chip" href="/plans"><Icon name="lock" size={14} /> MCQs</Link>)}
                  </span>
                </li>);
            })}
          </ul>
        </section>)}
      {groups.filter(([, r]) => r.length).map(([title, r]) => (
        <section key={title} className="card" aria-label={title}>
          <div className="card-head"><h2 className="grow">{title}</h2><span className="tag">{r.length}</span></div><ul className="lines">
          {r.map((x) => (
            <li key={x.key}>
              <span className="grow">{x.href ? <Link className="cover" href={x.href}><b>{x.title}</b></Link> : <b className="muted">{x.title}</b>}<small>{x.where}</small>{x.snippet && <small className="snippet">{`…${x.snippet}…`}</small>}</span>
              {x.href ? <Icon name="chev" size={17} /> : <span className="over"><LockedLink /></span>}
            </li>))}</ul>
        </section>))}
    </>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Empty } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { studentPools } from "@/lib/student/start";

export default async function WrongReview() {
  const v = await requireViewer();
  const [cat, pools] = await Promise.all([getCatalog(), studentPools(v.id)]);
  const ids = [...pools.wrong];
  const sb = await createClient();
  const { data } = ids.length ? await sb.from("mcqs").select("id,public_id,stem,topic_id").in("id", ids.slice(0, 300)) : { data: [] }; // RLS: only what the plan can read
  const rows = (data ?? []).filter((m) => placeOf(cat, m.topic_id));
  return (
    <>
      <h1>Questions I got wrong</h1>
      {rows.length === 0 ? <div style={{ marginTop: 20 }}><Empty icon="check" title="No wrong answers to review" href="/qbank" action="Open MCQ Bank">A question you answer wrongly waits here until you get it right.</Empty></div> : (<>
        <div className="actions"><Link className="btn-link" href="/qbank/review/retry?mode=tutor">Retry {plural(rows.length, "question")} in Tutor mode</Link><Link className="btn-link ghost" href="/qbank/review/retry?mode=practice">Practice mode</Link></div>
        <section className="contents">{rows.map((m) => { const p = placeOf(cat, m.topic_id)!; return (
          <Link key={m.id} className="contents-row" href={`/qbank/start?mcq=${m.id}&mode=tutor`}><span className="grow"><b>{m.stem.length > 110 ? `${m.stem.slice(0, 110)}…` : m.stem}</b><small>{m.public_id}, {p.topic.title}, {p.subject.title}</small></span><Icon name="chev" size={17} /></Link>); })}
        </section></>)}
    </>
  );
}

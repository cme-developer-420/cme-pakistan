import Link from "next/link";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { studentPools } from "@/lib/student/start";

export default async function WrongReview() {
  const v = await requireViewer();
  const pools = await studentPools(v.id);
  const ids = [...pools.wrong];
  const sb = await createClient();
  const { data } = ids.length ? await sb.from("mcqs").select("id,public_id,stem").in("id", ids.slice(0, 300)) : { data: [] }; // RLS: only what the plan can read
  return (
    <>
      <h1>Questions I got wrong</h1>
      {!data?.length ? <div className="card empty" style={{ marginTop: 16 }}>No wrong answers to review. Nice work.</div> : (<>
        <p className="inline-form" style={{ margin: "12px 0" }}><Link className="btn-link" href="/qbank/review/retry?mode=tutor">Retry all in Tutor mode</Link><Link className="btn-link ghost" href="/qbank/review/retry?mode=practice">Retry all in Practice mode</Link></p>
        <section className="card"><ul className="list">{data.map((m) => <li key={m.id} className="row-link"><span><b>{m.public_id}</b> — {m.stem.slice(0, 100)}</span><Link href={`/qbank/start?mcq=${m.id}&mode=tutor`}>Try again</Link></li>)}</ul></section></>)}
    </>
  );
}

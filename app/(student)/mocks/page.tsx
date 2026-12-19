import Link from "next/link";
import { LockedLink } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { startMock } from "@/lib/student/mock-actions";

export default async function Mocks() {
  const v = await requireViewer();
  const sb = await createClient();
  const { data: mocks } = await sb.from("mock_exams").select("id,title,question_count,time_limit_minutes,scope").eq("status", "published").order("published_at", { ascending: false });
  const db = createAdminClient();
  const { data: mine } = await db.from("mock_sessions").select("id,mock_id,score,total,submitted_at").eq("student_id", v.id).order("started_at", { ascending: false }).limit(200);
  return (
    <>
      <h1>Mock Exams</h1>
      <p className="muted">Timed exams with a server clock. No notes, hints or AI during the exam. Results and explanations appear right after you submit.</p>
      {v.plan === "free" && <p className="notice">Mock exams are part of the paid plans. <LockedLink label="See plans" /></p>}
      {!mocks?.length ? <div className="card empty" style={{ marginTop: 16 }}>Mock exams are coming soon.</div> : (
        <div className="stack" style={{ marginTop: 16 }}>{mocks.map((m) => {
          const open = mine?.find((x) => x.mock_id === m.id && !x.submitted_at), past = mine?.filter((x) => x.mock_id === m.id && x.submitted_at) ?? [];
          return (
            <section key={m.id} className="card"><div className="row" style={{ margin: 0 }}><h2 style={{ fontSize: 20 }}>{m.title}</h2>
              {v.plan === "free" ? <LockedLink /> : <form action={startMock}><input type="hidden" name="mock" value={m.id} /><button className="btn-primary" style={{ padding: "0 20px" }}>{open ? "Resume exam" : "Start exam"}</button></form>}</div>
              <p className="muted">{[(m.scope as { label?: string }).label, `${m.question_count} questions`, `${m.time_limit_minutes} minutes`].filter(Boolean).join(" · ")}</p>
              {past.length > 0 && <ul className="list">{past.slice(0, 3).map((x) => <li key={x.id}><Link href={`/mock/${x.id}/result`}>Score {x.score}/{x.total} — {new Date(x.submitted_at!).toLocaleDateString("en-GB")}</Link></li>)}</ul>}
            </section>);
        })}</div>)}
    </>
  );
}

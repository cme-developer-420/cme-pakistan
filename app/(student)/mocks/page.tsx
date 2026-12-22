import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ExampleHall } from "@/components/Examples";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { plural } from "@/lib/student/catalog";
import { startMock } from "@/lib/student/mock-actions";
import { isTestTitle, seesTest } from "@/lib/student/test-content";
import { pktDay } from "@/lib/time";

const RULES = [
  ["One timer for the whole exam", "It keeps running if you close the page. Your answers are saved as you go."],
  ["Move between questions freely", "Flag one and come back to it from the question palette."],
  ["No notes, hints or AI Tutor", "The same conditions as the hall."],
  ["Marked the moment you submit", "Then every option of every question is explained."],
] as const;

export default async function Mocks() {
  const v = await requireViewer();
  const free = v.plan === "free";
  const [{ data }, { data: mine }] = await Promise.all([
    (await createClient()).from("mock_exams").select("id,title,question_count,time_limit_minutes,scope").eq("status", "published").order("published_at", { ascending: false }),
    createAdminClient().from("mock_sessions").select("id,mock_id,score,total,submitted_at").eq("student_id", v.id).order("started_at", { ascending: false }).limit(200),
  ]);
  const mocks = (data ?? []).filter((m) => seesTest(v.email) || !isTestTitle(m.title));
  return (
    <>
      <h1>Mock Exams</h1>
      <p className="lede">Timed papers that feel like the hall and are marked the moment you submit.</p>
      {free && <section className="unlock-bar unlock"><p><Icon name="lock" size={18} />Mock exams are part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section>}
      {mocks.length > 0 && (
        <section className="contents" aria-label="Exams" style={{ marginBottom: 40 }}>
          {mocks.map((m) => {
            const own = (mine ?? []).filter((x) => x.mock_id === m.id), open = own.some((x) => !x.submitted_at), past = own.filter((x) => x.submitted_at).slice(0, 3);
            return (
              <div key={m.id} className="contents-row mock-row">
                <span className="grow"><b className="mod-name">{m.title}</b><small>{[(m.scope as { label?: string }).label, plural(m.question_count, "question"), plural(m.time_limit_minutes, "minute")].filter(Boolean).join(", ")}</small>
                  {past.map((x) => <Link key={x.id} className="link" href={`/mock/${x.id}/result`}>Scored {x.score} of {x.total} on {pktDay(x.submitted_at!)}</Link>)}</span>
                {free ? <span className="lock"><Icon name="lock" size={16} /></span> : <form action={startMock}><input type="hidden" name="mock" value={m.id} /><button className="btn-primary">{open ? "Resume exam" : "Start exam"}</button></form>}
              </div>);
          })}
        </section>)}
      {(free || mocks.length === 0) && <ExampleHall />}
      <section aria-label="How a mock exam works">
        <div className="sec-head"><h2>How a mock works</h2></div>
        <ul className="rule-list" style={{ marginTop: 0 }}>{RULES.map(([t, d]) => <li key={t}><b>{t}</b><small>{d}</small></li>)}</ul>
      </section>
    </>
  );
}

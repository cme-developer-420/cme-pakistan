import Link from "next/link";
import { Empty } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";
import { buildQuiz } from "./actions";
import { TopicPicker } from "./TopicPicker";

const MODES = [["tutor", "Tutor", "Explains after each answer"], ["practice", "Practice", "Explains at the end"]];
const POOLS = [["mix", "Mix of everything", ""], ["new", "Not tried yet", ""], ["wrong", "Got wrong before", ""], ["bookmarked", "Bookmarked", ""]];

/** The settings half of the form. Free sees the same thing switched off: no field names, so nothing can be sent. */
function Choices({ off }: { off?: boolean }) {
  const radios = (legend: string, field: string, list: string[][]) => (
    <fieldset className="choice" disabled={off}><legend>{legend}</legend>
      {list.map(([v, l, d], i) => <label key={v}><input type="radio" name={off ? undefined : field} value={v} defaultChecked={i === 0} /><span>{l}{d && <small>{d}</small>}</span></label>)}
    </fieldset>);
  return (
    <section className="card form quiz-choices">
      <label>Number of questions<input name={off ? undefined : "count"} type="number" min={1} max={100} defaultValue={20} disabled={off} />{!off && <small className="muted">Up to 100</small>}</label>
      {radios("Mode", "mode", MODES)}
      {radios("Which questions", "pool", POOLS)}
    </section>);
}

export default async function QuizBuilder({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const v = await requireViewer();
  const sp = await searchParams;
  const free = v.plan === "free";
  const cat = await getCatalog();
  const groups = cat.blocks.map((b) => ({
    block: b.title,
    modules: cat.modules.filter((m) => m.block_id === b.id).map((m) => ({
      module: m.title,
      subjects: cat.subjects.filter((s) => s.module_id === m.id).map((s) => ({
        subject: s.title, topics: cat.topics.filter((t) => t.subject_id === s.id).map((t) => ({ id: t.id, title: t.title, mcqs: cat.countOf(t.id).mcqs })).filter((t) => t.mcqs > 0),
      })).filter((s) => s.topics.length),
    })).filter((m) => m.subjects.length),
  })).filter((g) => g.modules.length);
  const intro = <><h1>Quiz Builder</h1><p className="lede">Make one quiz from any mix of modules, subjects and topics.</p></>;

  if (free) return (
    <>
      {intro}
      <div className="grid-topic">
        <div>
          <section className="card unlock"><p>Quiz Builder is part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section>
          <section className="contents" aria-label="What you can mix">
            <h3>Pick from</h3>
            {cat.blocks.map((b) => (
              <div key={b.id} className="contents-row"><span className="tick-off" aria-hidden="true" /><span className="grow"><b>{b.title}</b><small>{cat.modules.filter((m) => m.block_id === b.id).map((m) => m.title).join(", ")}</small></span></div>))}
          </section>
        </div>
        <Choices off />
      </div>
    </>
  );
  return (
    <>
      {intro}
      {sp.error && <p className="error" role="alert" style={{ marginBottom: 16 }}>{sp.error}</p>}
      {groups.length === 0 ? <Empty icon="list" title="The first MCQs are being prepared" href="/browse" action="See the curriculum">You can build quizzes as soon as questions are published.</Empty> : (
        <form action={buildQuiz} className="grid-topic">
          <TopicPicker groups={groups} />
          <div><Choices /><button className="btn-primary">Start quiz</button></div>
        </form>)}
    </>
  );
}

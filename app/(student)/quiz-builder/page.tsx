import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";
import { buildQuiz } from "./actions";
import { QuizDemo } from "./QuizDemo";
import { TopicPicker } from "./TopicPicker";

const MODES = [["tutor", "Tutor", "Explains after each answer"], ["practice", "Practice", "Explains at the end"]];
const POOLS = [["mix", "Mix of everything", ""], ["new", "Not tried yet", "Only questions you have not seen"], ["wrong", "Got wrong before", "Your past mistakes, asked again"], ["bookmarked", "Bookmarked", "The questions you saved"]];

/** The settings half of the form. */
function Choices() {
  const radios = (legend: string, field: string, list: string[][]) => (
    <fieldset className="choice"><legend>{legend}</legend>
      {list.map(([v, l, d], i) => <label key={v}><input type="radio" name={field} value={v} defaultChecked={i === 0} /><span>{l}{d && <small>{d}</small>}</span></label>)}
    </fieldset>);
  return (
    <section className="card form quiz-choices">
      <label>Number of questions<input name="count" type="number" min={1} max={100} defaultValue={20} /><small className="muted">Up to 100</small></label>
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
  const intro = <><h1>Quiz Builder</h1><p className="lede">One quiz from any mix of modules, subjects and topics.</p></>;

  if (free || groups.length === 0) return (
    <>
      {intro}
      <div className={free ? "unlock" : undefined}><QuizDemo paid={!free} modules={cat.modules.map((m) => m.title)} subjects={[...new Set(cat.subjects.map((s) => s.title))]} /></div>
      <ul className="rule-list">{POOLS.slice(1).map(([, l, d]) => <li key={l}><b>{l}</b><small>{d}</small></li>)}</ul>
    </>
  );
  return (
    <>
      {intro}
      {sp.error && <p className="error" role="alert" style={{ marginBottom: 16 }}>{sp.error}</p>}
      <form action={buildQuiz} className="grid-topic">
        <TopicPicker groups={groups} />
        <div><Choices /><button className="btn-primary">Start quiz</button></div>
      </form>
    </>
  );
}

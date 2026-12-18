import { LockedLink } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { getCatalog } from "@/lib/student/catalog";
import { buildQuiz } from "./actions";
import { TopicPicker } from "./TopicPicker";

export default async function QuizBuilder({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const v = await requireViewer();
  const sp = await searchParams;
  if (v.plan === "free") {
    return (<><h1>Quiz Builder</h1><section className="card" style={{ marginTop: 16 }}><p><LockedLink label="Included in Monthly and Yearly" /></p>
      <p className="muted">Build your own quiz from any blocks, modules, subjects and topics: choose how many questions, Tutor or Practice, and whether they are new, previously wrong, bookmarked or a mix.</p></section></>);
  }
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
  return (
    <>
      <h1>Quiz Builder</h1>
      <p className="muted">Mix topics from different modules. Questions come from the existing CME bank only.</p>
      {sp.error && <p className="error" role="alert">{sp.error}</p>}
      <form action={buildQuiz} className="form" style={{ marginTop: 16 }}>
        {groups.length ? <TopicPicker groups={groups} /> : <div className="card empty">No questions are published yet.</div>}
        <div className="field-row">
          <label>How many questions (up to 100)<input name="count" type="number" min={1} max={100} defaultValue={20} /></label>
          <label>Mode<select name="mode" defaultValue="tutor"><option value="tutor">Tutor — explanation after each answer</option><option value="practice">Practice — answers at the end</option></select></label>
        </div>
        <label>Which questions<select name="pool" defaultValue="mix"><option value="mix">Mix of everything</option><option value="new">New (not tried yet)</option><option value="wrong">Previously wrong</option><option value="bookmarked">Bookmarked</option></select></label>
        <button className="btn-primary" disabled={!groups.length}>Start quiz</button>
      </form>
    </>
  );
}

import { Icon } from "./Icon";
import { Bar } from "./ui";

/* Worked examples for the locked previews. The page text is the heart failure passage of docs/AI-TEST-PACK.md and the
   answers are GPT Luna's recorded answers to it (docs/ai-test-results/gpt-6-luna.md, questions 17 and 6), word for word. */

/** A page of notes with one line picked out and what the AI Tutor says about it. */
export function ExamplePage() {
  return (
    <section className="example" aria-label="Example page of notes">
      <div className="example-head"><b>Example page</b><span>Lecture notes</span></div>
      <div className="sample-page">
        <h3>Heart failure</h3>
        <p>Heart failure is the inability of the heart to pump enough blood to meet the body&apos;s needs. In left ventricular failure, blood backs up into the lungs, causing breathlessness and orthopnoea. <mark>In right ventricular failure, blood backs up into the body, causing ankle oedema and raised JVP.</mark></p>
      </div>
      <p className="sample-ask" style={{ margin: 0 }}><Icon name="pen" size={18} /><span>Select any line and the AI Tutor explains just that part.</span></p>
    </section>
  );
}

export function ExampleAnswers() {
  const src = <div className="answer-src"><Icon name="book" size={14} /><div>Source: Heart failure, lecture notes</div></div>;
  return (
    <section className="example" aria-label="Example conversation">
      <div className="example-head"><b>Example conversation</b><span>English and Roman Urdu</span></div>
      <div className="talk">
        <div className="bubble-q">Why does ankle oedema occur in right ventricular failure?</div>
        <div className="bubble-a"><div className="answer-text">Ankle oedema occurs because blood backs up into the body in right ventricular failure. The material links this backup of blood with ankle oedema and raised JVP.</div>{src}</div>
        <div className="bubble-q">Orthopnoea kya hota hai, bas itna batao.</div>
        <div className="bubble-a"><div className="answer-text">Orthopnoea, left ventricular failure mein lungs mein blood back up hone se hone wali breathlessness hai.</div>{src}</div>
      </div>
    </section>
  );
}

const BARS = [["Anatomy", 81], ["Histology", 74], ["Physiology", 68], ["Biochemistry", 46]] as const;
/** What Analytics looks like once a student has answered questions. Marked as an example. */
export function ExampleAnalytics() {
  return (
    <section className="example" aria-label="Example of Analytics">
      <div className="example-head"><b>Example results</b><span>Accuracy by subject</span></div>
      <div className="example-body">
        <div className="sample-bars" style={{ marginTop: 0 }}>{BARS.map(([s, p]) => <div key={s}><span>{s}</span><Bar pct={p} color={p < 60 ? "var(--warn)" : "var(--navy-700)"} /><b>{p}%</b></div>)}</div>
        <p className="example-note">Biochemistry is under 60%, so its topics are listed for revision first.</p>
      </div>
    </section>
  );
}

/** The exam room, drawn as an example: running clock, one question, palette. No explanation, because a mock shows none. */
export function ExampleHall() {
  const answered = [1, 2, 3, 5, 6, 8], flagged = [4];
  return (
    <section className="hall" aria-label="Example of a mock exam">
      <div className="hall-top"><span>Example paper</span><b>24:10</b></div>
      <div className="hall-body">
        <div>
          <p className="q">Which finding points to right ventricular failure rather than left?</p>
          <ol>{["Breathlessness", "Orthopnoea", "Raised JVP", "Raised BNP"].map((o, i) => <li key={o} className={i === 2 ? "on" : ""}><b>{"ABCD"[i]}</b>{o}</li>)}</ol>
        </div>
        <div className="hall-pal">{Array.from({ length: 20 }, (_, i) => i + 1).map((n) => <i key={n} className={n === 9 ? "c" : answered.includes(n) ? "a" : flagged.includes(n) ? "f" : ""}>{n}</i>)}<p>Filled is answered, gold is flagged.</p></div>
      </div>
    </section>
  );
}

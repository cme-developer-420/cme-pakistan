import { Icon } from "./Icon";

/** Example for the locked AI Tutor panel, marked as an example: GPT Luna's recorded answers to the test pack passage
 *  (docs/ai-test-results/gpt-6-luna.md, questions 17 and 6), word for word. */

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

"use client";

import { useId, useState, type CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { Rich, RichLine } from "@/components/Rich";
import type { Picture } from "@/lib/r2";
import type { Key, QOption } from "@/lib/student/quiz";

/** Keeps its place free while it loads, so an open explanation does not jump. */
export function McqPicture({ pic, alt, className }: { pic: Picture; alt: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={pic.url} width={pic.w} height={pic.h} style={pic.w ? { width: pic.w } : undefined} alt={alt} loading="lazy" />;
}

/**
 * The options of one question. Before the answer they are choices. With `answer` (which the server sends only after the
 * student has answered) the right one turns green, a wrong choice red, and the explanation opens under each option.
 * Each one can be closed and opened again. Tutor Mode, every review and the admin preview use this same component.
 */
export function McqOptions({ options, chosen, answer, waiting, onChoose }: { options: QOption[]; chosen?: string; answer?: Key; waiting?: boolean; onChoose?: (id: string) => void }) {
  const [shut, setShut] = useState<string[]>([]), [live, setLive] = useState(!answer), id = useId(); // live: the answer arrives while the student watches
  const toggle = (o: string) => { setLive(false); setShut((s) => (s.includes(o) ? s.filter((x) => x !== o) : [...s, o])); };
  const others = options.filter((o) => o.id !== answer?.correctId && o.id !== chosen).map((o) => o.id);
  const turn = (o: string) => (o === answer?.correctId ? 0 : o === chosen ? 1 : 2 + others.indexOf(o)); // the right one opens first
  return (
    <div className="mcq-answer" data-live={(live && !!answer) || undefined}>
      <div role={answer ? "group" : "radiogroup"} aria-label={answer ? "Options with explanations" : "Options"} className="opts">
        {options.map((o) => {
          const right = o.id === answer?.correctId, mine = chosen === o.id, why = answer?.explanations[o.id], look = answer?.rich?.why[o.id], pic = right ? answer?.image : undefined, more = !!why || !!pic, open = more && !shut.includes(o.id);
          return (
            <div key={o.id} data-wait={(waiting && mine) || undefined} className={`opt-box${answer ? (right ? " correct" : mine ? " wrong" : " seen") : mine ? " chosen" : ""}`} style={{ "--turn": turn(o.id) } as CSSProperties}>
              <button type="button" className="opt" disabled={answer ? !more : !onChoose} {...(answer ? { "aria-expanded": more ? open : undefined, "aria-controls": `${id}${o.id}` } : { role: "radio", "aria-checked": mine })}
                onClick={() => (answer ? toggle(o.id) : onChoose?.(o.id))}
                onKeyDown={(e) => { const t = !answer && e.key >= "1" && e.key <= "5" && options[Number(e.key) - 1]; if (t) onChoose?.(t.id); }}>
                <i className="dot" /><b>{`${o.label}.`}</b><span className={o.rich ? "grow rich" : "grow"}>{o.rich ? <RichLine blocks={o.rich} /> : o.text}</span>
                {answer && (right || mine) && <span className="opt-tag"><Icon name={right ? "check" : "x"} size={16} />{right ? (mine ? "Your answer, correct" : "Correct answer") : "Your answer"}</span>}
                {more && <Icon name="down" size={18} />}
              </button>
              <div className="why" id={`${id}${o.id}`} data-open={open || undefined}><div>{more && <div className="why-in">{why && (look ? <Rich blocks={look} /> : <p>{why}</p>)}{pic && <McqPicture className="why-pic" pic={pic} alt="Diagram for this explanation" />}</div>}</div></div>
            </div>);
        })}
      </div>
      {answer?.keyPoint && <aside className="key-point" aria-label="Key point"><span><Icon name="bulb" size={20} /></span>{answer.rich?.key ? <div><b>Key point</b><Rich blocks={answer.rich.key} /></div> : <p><b>Key point</b>{answer.keyPoint}</p>}</aside>}
    </div>);
}

import type { MouseEvent, ReactNode } from "react";
import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import type { CardFace } from "@/lib/student/card-actions";

export const KIND = { qa: "Question", cloze: "Fill the blank", image: "Name the label", compare: "Compare" } as const;

/** One card with two sides, turned in 3D by CSS (student.css, "flashcards"). Give it a new key for every card: the next one starts on its front and never turns back over its own answer. */
export function FlipCard({ card, turned, seen, onFlip }: { card: CardFace; turned: boolean; seen: boolean; onFlip: () => void }) {
  return (
    <div className={`flip${turned ? " turned" : seen ? " again" : ""}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("a") && !getSelection()?.toString()) onFlip(); }}>
      <div className="flip-in">
        <div className="flip-face" inert={turned}><span className="tag">{KIND[card.kind]}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {card.image && <img src={card.image} alt="Picture for this card" />}
          <p className="study-front">{card.front}</p><small className="flip-hint"><Icon name="refresh" size={15} />Click or tap the card to flip it</small></div>
        <div className="flip-face back" inert={!turned}><span className="tag">Answer</span><p className="study-back">{card.back}</p>
          <footer><small>{card.place}</small>{card.source && <Link className="link" href={card.source.href} prefetch={false}><Icon name="book" size={16} />{card.source.label}</Link>}</footer></div>
      </div>
    </div>);
}

/** The strip above the cards: which set this is, and its figures. */
export const SetStrip = ({ head, children }: { head: ReactNode; children: ReactNode }) => <section className="card study-strip" aria-label="This set">{head}{children}</section>;

/** After a click with the mouse a button lets go of the keyboard, so the next Space turns the card and does not press the button again. Someone on Tab and Enter keeps their place. */
export const letGo = (e: MouseEvent) => { if (e.detail) (document.activeElement as HTMLElement | null)?.blur(); };

/** Space turns the card, unless the student is typing or on a control of their own. */
export const isTyping = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest("input, textarea, select, a, .tutor-panel");

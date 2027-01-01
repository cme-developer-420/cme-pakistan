"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "@/components/Link";
import { Icon } from "@/components/Icon";
import { reviewCard, type CardFace } from "@/lib/student/card-actions";
import { FlipCard, isTyping, letGo, SetStrip } from "../FlipCard";

/** Review all: every card of a topic in order, as often as wanted. There is nothing to grade, and nothing is saved. */
export function Browse({ topic, first, total, back, head, preview }: { topic: string; first: CardFace; total: number; back: string; head: ReactNode; preview?: boolean }) {
  const [at, setAt] = useState(0), [card, setCard] = useState<CardFace | null>(first), [turned, setTurned] = useState(false), [seen, setSeen] = useState(false), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const kept = useRef(new Map<number, { t: number; card: Promise<CardFace | null> }>()); // asked for once: Next waits for the request already on its way, Previous needs none
  const get = useCallback((n: number) => {
    const have = kept.current.get(n); if (have && Date.now() - have.t < 9 * 60_000) return have.card; // the address of a picture lasts ten minutes
    const card = (preview ? fetch(`/preview/data?op=card&topic=${topic}&n=${n}`).then((r) => r.json() as Promise<{ card: CardFace | null }>) : reviewCard(topic, n)).then((r) => r.card).catch(() => null); kept.current.set(n, { t: Date.now(), card });
    void card.then((c) => { if (!c) kept.current.delete(n); });
    return card;
  }, [topic, preview]);
  useEffect(() => { kept.current.set(0, { t: Date.now(), card: Promise.resolve(first) }); }, [first]);

  // Its own "busy", not a transition: a transition would also wait for the card fetched ahead and lose a quick press of Next.
  const go = useCallback(async (n: number) => { if (busy || n < 0 || n > total) return;
    if (n === total) { setAt(n); setCard(null); return; }
    setBusy(true); const c = await get(n); setBusy(false);
    if (!c) { setMsg("The next card did not load. Check your connection and try again."); return; }
    setCard(c); setAt(n); setTurned(false); setSeen(false); setMsg("");
  }, [busy, total, get]);
  const flip = useCallback(() => { setTurned((t) => !t); setSeen(true); }, []);

  useEffect(() => { if (card && at + 1 < total) void get(at + 1); }, [card, at, total, get]); // the next one is ready before it is asked for
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === " " && card && !(e.target as HTMLElement).closest("button")) { e.preventDefault(); if (!e.repeat) flip(); }
      if (e.key === "ArrowRight" && card) go(at + 1);
      if (e.key === "ArrowLeft") go(at - 1);
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [card, at, go, flip]);

  return (
    <>
      <SetStrip head={head}><span className="tag"><Icon name="cards" size={16} />Review all</span><small>{`Card ${Math.min(at + 1, total)} of ${total}`}</small></SetStrip>
      {!card ? (
        <section className="card study-end"><span className="mini big round"><Icon name="check" size={28} /></span><h2>{total === 1 ? "That was the only card" : `That was all ${total} cards`}</h2>
          <p>This was revision only. Your review dates and your new cards for today are as they were.</p>
          <div className="actions"><button type="button" className="btn-ghost" onClick={() => go(0)}><Icon name="refresh" size={17} />Start again</button><Link className="btn" href={back}>Back to the card sets</Link></div></section>
      ) : (
        <div className="study browse" onClick={letGo}>
          <button type="button" className="icon-btn boxed" aria-label="Previous card" disabled={at === 0 || busy} onClick={() => go(at - 1)}><Icon name="back" size={20} /></button>
          <article className="study-card" aria-busy={busy}><FlipCard key={`${card.id}-${at}`} card={card} turned={turned} seen={seen} onFlip={flip} /></article>
          <button type="button" className="icon-btn boxed" aria-label="Next card" disabled={busy} onClick={() => go(at + 1)}><Icon name="chev" size={20} /></button>
          <div className="study-foot"><Link className="btn-ghost" href={back}>Exit</Link>
            <button type="button" className="btn" onClick={flip}><Icon name="refresh" size={18} />{turned ? "Show question" : "Show answer"}<kbd>Space</kbd></button></div>
          <p className="browse-note">Flip through every card. Nothing here changes your review dates.</p>
          <p className="sr-only" role="status">{turned ? `Answer: ${card.back}` : ""}</p>
          {msg && <p className="error" role="alert">{msg}</p>}
        </div>)}
    </>);
}

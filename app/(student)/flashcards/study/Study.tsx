"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { markCard, nextCard, rateCard, type StudyCard, type StudyScope } from "@/lib/student/card-actions";

const RATINGS = [[1, "Again"], [2, "Hard"], [3, "Good"], [4, "Easy"]] as const;
const KIND = { qa: "Question", cloze: "Fill the blank", image: "Name the label", compare: "Compare" } as const;

/** One card: think, turn it, say how it went. Space turns the card, 1 to 4 rate it. */
export function Study({ scope, first, total, back, newLeft }: { scope: StudyScope; first: StudyCard | null; total: number; back: string; newLeft: boolean }) {
  const [card, setCard] = useState(first), [open, setOpen] = useState(false), [n, setN] = useState(0), [skipped, setSkipped] = useState<string[]>([]);
  const [prev, setPrev] = useState<StudyCard | null>(null), [looking, setLooking] = useState(false), [msg, setMsg] = useState(""), [pending, start] = useTransition();
  const shown = looking ? prev : card, face = looking || open;

  const load = (skip: string[]) => start(async () => { const r = await nextCard(scope, skip); setCard(r.card); setOpen(false); setMsg(r.error ?? ""); });
  const rate = useCallback((g: number) => { if (!card || !open || pending || looking) return;
    start(async () => { const r = await rateCard(card.id, g, card.last, scope, skipped); if (!r.ok) { setMsg(r.error ?? ""); return; } setPrev(card); setN((x) => x + 1); setCard(r.next ?? null); setOpen(false); setMsg(""); }); }, [card, open, pending, looking, scope, skipped]);
  const later = () => { if (looking) return setLooking(false); if (!card || pending) return; const s = [...skipped, card.id]; setSkipped(s); load(s); };
  const mark = () => { if (!shown || pending) return; const on = !shown.marked, put = (c: StudyCard | null) => (c?.id === shown.id ? { ...c, marked: on } : c); setCard(put); setPrev(put); start(async () => { if (!(await markCard(shown.id, on)).ok) setMsg("The mark was not saved. Please try again."); }); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, a, .tutor-panel")) return;
      if (e.key === " " && !(e.target as HTMLElement).closest("button")) { e.preventDefault(); setOpen(true); }
      if (["1", "2", "3", "4"].includes(e.key)) rate(Number(e.key));
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [rate]);

  if (!shown) return (
    <section className="card study-end"><span className="mini big round"><Icon name="check" size={28} /></span><h2>{n ? `You reviewed ${n} ${n === 1 ? "card" : "cards"}` : skipped.length ? "You skipped every card in this set" : "Nothing to review here now"}</h2>
      <p>{msg || (newLeft ? "You have started all the new cards for today. The rest wait until tomorrow." : n ? "Each card comes back on the day you are likely to need it." : "Cards come back here on the day they are due.")}</p>
      <div className="actions">{skipped.length > 0 && <button className="btn-ghost" disabled={pending} onClick={() => { setSkipped([]); load([]); }}>Go through the skipped cards</button>}<Link className="btn-navy" href={back}>Back to the card sets</Link></div></section>);

  return (
    <div className="study">
      <button type="button" className="icon-btn boxed" aria-label="Look at the previous card" disabled={!prev || looking} onClick={() => setLooking(true)}><Icon name="back" size={20} /></button>
      <article className="card study-card" aria-busy={pending}>
        <header><span className="tag">{looking ? "Previous card" : face ? "Back (answer)" : "Front (question)"}</span><span className="tag">{KIND[shown.kind]}</span>{shown.isNew && !looking && <span className="tag">New</span>}<span className="grow" />
          <button type="button" className="icon-btn" aria-pressed={shown.marked} aria-label={shown.marked ? "Remove the mark" : "Mark this card"} title={shown.marked ? "Remove the mark" : "Mark this card"} onClick={mark}><Icon name="bookmark" size={19} /></button>
          {!looking && <span className="tag">{`Card ${Math.min(n + 1, Math.max(total, n + 1))} of ${Math.max(total, n + 1)}`}</span>}</header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown.image && <img src={shown.image} alt="Picture for this card" />}
        <p className="study-front">{shown.front}</p>
        {face ? <div className="study-back" role="status"><p>{shown.back}</p><footer><small>{shown.place}</small>{shown.source && <Link className="link" href={shown.source.href} prefetch={false}><Icon name="book" size={16} />{shown.source.label}</Link>}</footer></div>
          : <button type="button" className="btn-navy" onClick={() => setOpen(true)}><Icon name="eye" size={19} />Show answer<kbd>Space</kbd></button>}
      </article>
      <button type="button" className="icon-btn boxed" aria-label={looking ? "Back to the current card" : "Leave this card for later"} disabled={pending} onClick={later}><Icon name="chev" size={20} /></button>
      <div className="study-foot"><Link className="btn-ghost" href={back}>Exit</Link>
        <div className="rates" role="group" aria-label="How well did you remember it?">{RATINGS.map(([g, l]) => <button key={g} type="button" className={`rate r${g}`} disabled={!open || looking || pending} onClick={() => rate(g)}><b>{l}</b><small>{open && !looking ? shown.times[g] : " "}</small></button>)}</div></div>
      {msg && <p className="error" role="alert">{msg}</p>}
    </div>);
}

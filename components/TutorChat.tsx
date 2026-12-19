"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { askAction, usageAction } from "@/lib/ai/actions";
import type { AskResult, Source, Usage } from "@/lib/ai/tutor";
import type { HighlightMode, Mode } from "@/lib/ai/prompt";
import { Icon } from "./Icon";

type Msg = { q: string; a?: string; refused?: boolean; sources?: Source[]; error?: string };
const MODE_LABEL: [Mode, string][] = [["normal", "Normal"], ["short", "Short"], ["detail", "Detail"], ["exam", "Exam points"]];
const H_LABEL: [HighlightMode, string][] = [["simple", "Explain simply"], ["exam", "Exam points"], ["example", "Give an example"]];
const PLAN_LABEL = { free: "Free", monthly: "Monthly", yearly: "Yearly" } as const;

export function UsageStrip({ u }: { u: Usage }) {
  const dayLeft = Math.max(0, u.dayLimit - u.dayUsed), monthLeft = Math.max(0, u.monthLimit - u.monthUsed);
  return (
    <div className="chat-usage">
      <div><b>{PLAN_LABEL[u.plan]} plan</b><span>{dayLeft} of {u.dayLimit} left today · {monthLeft} of {u.monthLimit} this month</span></div>
      <div className="bar"><i style={{ width: `${u.monthLimit ? (monthLeft / u.monthLimit) * 100 : 0}%` }} /></div>
    </div>
  );
}

export function Answer({ m }: { m: Msg }) {
  if (m.error) return <div className="bubble-a bubble-err" role="alert"><Icon name="alert" size={16} /> {m.error}</div>;
  if (m.refused) return (
    <div className="bubble-a bubble-refuse" role="status">
      <b><Icon name="alert" size={15} /> Not in CME material</b>
      <p>{m.a}</p>
      <p className="small">I can only answer from CME material, and I could not find this in the notes. Try asking about a CME topic.</p>
    </div>
  );
  return (
    <div className="bubble-a">
      <div className="answer-text">{m.a}</div>
      {!!m.sources?.length && (
        <div className="answer-src"><Icon name="book" size={14} /><div>{m.sources.map((s) => <div key={s.label}>Source: {s.href ? <Link href={s.href}>{s.label}</Link> : s.label}</div>)}</div></div>
      )}
    </div>
  );
}

/** AI tutor chat: used on /tutor and in the robot drawer. Every limit/plan check happens on the server. */
export function TutorChat({ highlight, topicId }: { highlight?: { text: string; from: string } | null; topicId?: string | null }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [configured, setConfigured] = useState(true);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [mode, setMode] = useState<Mode>("normal");
  const [text, setText] = useState("");
  const [conv, setConv] = useState<string | null>(null);
  const [hl, setHl] = useState(highlight ?? null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { let live = true; usageAction().then((r) => { if (live) { setUsage(r.usage); setConfigured(r.configured); } }); return () => { live = false; }; }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [msgs.length, pending]);

  const apply = (q: string, r: AskResult) => {
    setMsgs((m) => [...m.slice(0, -1), r.ok ? { q, a: r.answer, refused: r.refused, sources: r.sources } : { q, error: r.error }]);
    if (r.ok) { setUsage(r.usage); setConv(r.conversationId); } else if (r.usage) setUsage(r.usage);
  };
  const send = (q: string, h?: { mode: HighlightMode }) => {
    const shown = h && hl ? `${H_LABEL.find(([k]) => k === h.mode)?.[1] ?? "Ask"}: “${hl.text.slice(0, 140)}${hl.text.length > 140 ? "…" : ""}”${q ? " — " + q : ""}` : q;
    setMsgs((m) => [...m, { q: shown }]); setText("");
    start(async () => {
      const r = await askAction({ question: q, mode, topicId: topicId ?? null, conversationId: conv, highlight: h && hl ? { from: hl.from, text: hl.text, mode: h.mode } : null });
      apply(shown, r);
    });
  };
  const atLimit = !!usage && usage.monthUsed >= usage.monthLimit;
  const disabled = pending || !configured || atLimit;

  return (
    <div className="chat">
      {usage && <UsageStrip u={usage} />}
      <div className="chat-log" aria-live="polite">
        {!configured && <p className="notice">The AI tutor is not available yet. Everything else on CME works as normal.</p>}
        {usage?.overDaily && !atLimit && <p className="notice small">You have reached today&apos;s {usage.dayLimit} questions. You can keep going — extra questions today come out of your monthly {usage.monthLimit}.</p>}
        {atLimit && <p className="notice">You have used all {usage!.monthLimit} AI questions for this month. They reset on the 1st (Pakistan time).</p>}
        {hl && (
          <div className="hl-card">
            <span className="eyebrow">Highlighted from your notes</span>
            <blockquote>{hl.text}</blockquote>
            <div className="chips">{H_LABEL.map(([k, l]) => <button key={k} type="button" className="chip" disabled={disabled} onClick={() => send("", { mode: k })}>{l}</button>)}</div>
            <button type="button" className="link-btn small" onClick={() => setHl(null)}>Ask something else instead</button>
          </div>
        )}
        {msgs.length === 0 && !hl && configured && <p className="muted chat-empty">Ask about any CME topic. Answers come only from CME notes, with the source shown. Ask in English, Roman Urdu or Urdu — the answer comes back in the same language.</p>}
        {msgs.map((m, i) => (
          <div key={i} className="chat-turn">
            <div className="bubble-q">{m.q}</div>
            {m.a || m.error ? <Answer m={m} /> : <div className="bubble-a typing" aria-label="Thinking"><i /><i /><i /></div>}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); const q = text.trim(); if (q.length >= 2) send(q, hl ? { mode: "followup" } : undefined); }}>
        <div className="chat-modes" role="radiogroup" aria-label="Answer length">
          {MODE_LABEL.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={mode === k} className="chip" onClick={() => setMode(k)}>{l}</button>)}
        </div>
        <div className="chat-row">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={hl ? "Ask about the highlighted text" : "Ask about a CME topic"} aria-label="Your question" disabled={disabled} />
          <button className="send" aria-label="Send" disabled={disabled || text.trim().length < 2}><Icon name="arrow" size={18} /></button>
        </div>
      </form>
    </div>
  );
}

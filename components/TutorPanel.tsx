"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "./Link";
import { usePathname } from "next/navigation";
import { askAction, conversationAction, explainAction, historyAction, usageAction, type PastChat } from "@/lib/ai/actions";
import type { AskReply, Source, UsageView } from "@/lib/ai/tutor";
import type { HighlightMode, Mode } from "@/lib/ai/prompt";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { AiMark } from "./AiMark";
import { Icon } from "./Icon";

type Msg = { q: string; a?: string | null; refused?: boolean; sources?: Source[]; error?: string };
type Highlight = { text: string; from: string };
type Explain = { sessionId: string; mcqId: string; publicId: string };
export type TutorRequest = { highlight?: Highlight; explain?: Explain };

const MODE_LABEL: [Mode, string][] = [["normal", "Normal"], ["short", "Short"], ["detail", "Detail"], ["exam", "Exam points"]];
const H_LABEL: [HighlightMode, string][] = [["simple", "Explain simply"], ["exam", "Exam points"], ["example", "Give an example"]];
const TODAY = { plenty: "Plenty left today", low: "Running low today", done: "Done for today" } as const;
const STARTERS = ["Explain ", "What is the difference between ", "Exam points on "]; // fill the box, never send
const PHONE = "(max-width: 900px)", BESIDE = "(max-width: 1280px)"; // up to here the page needs the room of the past chats
const UUID = /^[0-9a-f-]{36}$/;

/** Opens the one AI Tutor panel: the floating doctor, Highlight Ask AI (also inside the Tutor-mode notes frame), Explain my mistake. */
export function openTutor(req: TutorRequest = {}) {
  const target = window.parent !== window ? window.parent : window;
  target.postMessage({ type: "cme:tutor", ...req }, window.location.origin);
}

function Answer({ m }: { m: Msg }) {
  if (m.error) return <div className="bubble-a bubble-err" role="alert"><Icon name="alert" size={16} />{` ${m.error}`}</div>;
  if (m.refused) return (
    <div className="bubble-a bubble-refuse" role="status">
      <b><Icon name="alert" size={15} /> Not in CME material</b>
      <p>{m.a}</p>
      <p className="small">Try the name of a CME topic.</p>
    </div>
  );
  return (
    <div className="bubble-a">
      <div className="answer-text">{m.a?.split(/\*\*([^*\n]+)\*\*/).map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t))}</div>{/* the model marks bold as **words** */}
      {!!m.sources?.length && (
        <div className="answer-src"><Icon name="book" size={14} /><div>{m.sources.map((s) => <div key={s.label}>Source: {s.href ? <Link href={s.href}>{s.label}</Link> : s.label}</div>)}</div></div>
      )}
    </div>
  );
}

/** Usage in words, never numbers. Daily limit is soft (more comes from the month), monthly is hard. */
function UsageNote({ u }: { u: UsageView }) {
  const more = u.plan === "monthly" ? " Yearly gives you more." : "";
  return (
    <div className="chat-usage">
      <div><span>{u.month === "done" ? "Done for this month" : TODAY[u.today]}</span></div>
      {u.month === "done" ? <p className="small" style={{ margin: 0 }}>{`Your AI Tutor starts again on the 1st.${more}`}</p>
        : u.today === "done" ? <p className="small" style={{ margin: 0 }}>{`It starts again tomorrow. You can still ask now; it comes out of this month's share.${more}`}</p>
        : u.month === "low" ? <p className="small" style={{ margin: 0 }}>{`This month's share is running low. It starts again on the 1st.${more}`}</p> : null}
    </div>
  );
}

/** The one AI Tutor. The floating doctor, Highlight Ask AI and Explain my mistake open this panel; there is no other entry.
 *  On Free it opens locked: what it does and the way to the plans. No server action runs, so AI use stays zero. */
export function TutorPanel({ locked = false }: { locked?: boolean }) {
  const path = usePathname();
  const topicId = /^\/topic\/([0-9a-f-]{36})/.exec(path)?.[1] ?? null;
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState(true); // past conversations, beside the chat
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [configured, setConfigured] = useState(true);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [past, setPast] = useState<PastChat[] | null>(null);
  const [mode, setMode] = useState<Mode>("normal");
  const [text, setText] = useState("");
  const [conv, setConv] = useState<string | null>(null);
  const [hl, setHl] = useState<Highlight | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  const apply = useCallback((q: string, r: AskReply) => {
    setMsgs((l) => [...l.slice(0, -1), r.ok ? { q, a: r.answer, refused: r.refused, sources: r.sources } : { q, error: r.error }]);
    if (r.usage) setUsage(r.usage);
    if (r.ok) { setConv(r.conversationId); historyAction().then(setPast); }
  }, []);

  const explain = useCallback((e: Explain) => {
    const q = `Explain my mistake in ${e.publicId}`;
    setHl(null); setConv(null); setMsgs([{ q }]);
    start(async () => apply(q, await explainAction(e.sessionId, e.mcqId)));
  }, [apply]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "cme:tutor") return;
      setOpen(true);
      if (locked) return;
      if (window.matchMedia(BESIDE).matches) setSide(false); // asked from the page: the page stays in view beside the answer
      const h = e.data.highlight, x = e.data.explain;
      if (h && typeof h.text === "string" && typeof h.from === "string") setHl({ text: h.text.slice(0, 1500), from: h.from.slice(0, 120) });
      else if (x && UUID.test(String(x.sessionId)) && UUID.test(String(x.mcqId))) explain({ sessionId: x.sessionId, mcqId: x.mcqId, publicId: String(x.publicId ?? "MCQ").slice(0, 20) });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [explain, locked]);

  useEffect(() => {
    if (!open) return;
    if (!loaded.current && !locked) { loaded.current = true; usageAction().then((r) => { setUsage(r.usage); setConfigured(r.configured); }); }
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open, locked]);
  useEffect(() => { if (open && !locked && past === null) historyAction().then(setPast); }, [open, locked, past]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, pending, open]);

  const roomForChat = () => { if (window.matchMedia(PHONE).matches) setSide(false); }; // phones: the list makes way for the conversation
  const send = (q: string, h?: { mode: HighlightMode }) => {
    roomForChat();
    const shown = h && hl ? `${H_LABEL.find(([k]) => k === h.mode)?.[1] ?? "Ask"}: “${hl.text.slice(0, 140)}${hl.text.length > 140 ? "…" : ""}”${q ? " — " + q : ""}` : q;
    setMsgs((l) => [...l, { q: shown }]); setText("");
    start(async () => apply(shown, await askAction({ question: q, mode, topicId, conversationId: conv, highlight: h && hl ? { from: hl.from, text: hl.text, mode: h.mode } : null })));
  };
  const openPast = (id: string) => start(async () => {
    const turns = await conversationAction(id);
    setMsgs(turns.map((t) => ({ q: t.q, a: t.a ?? "", refused: t.refused, sources: t.sources })));
    setConv(id); setHl(null); roomForChat(); input.current?.focus();
  });
  const newChat = () => { setMsgs([]); setConv(null); setHl(null); roomForChat(); input.current?.focus(); };
  const monthDone = usage?.month === "done";
  const disabled = pending || !configured || monthDone;

  return (
    <>
      {!open && <button type="button" className="doctor" onClick={() => { setOpen(true); setSide(true); }} aria-label={locked ? "Ask the doctor, AI Tutor, part of the paid plans" : "Ask the doctor, AI Tutor"} title="AI Tutor"><AiMark size={62} />{locked && <span className="lock-badge"><Icon name="lock" size={11} /></span>}</button>}
      <AnimatePresence>{open && (
        <m.aside initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="tutor-panel" data-side={side ? "1" : "0"} role="dialog" aria-label="AI Tutor">
          <header className="drawer-head">
            <button type="button" className="icon-btn" aria-label={side ? "Hide past chats" : "Show past chats"} title={side ? "Hide past chats" : "Show past chats"} aria-expanded={side} aria-controls="past-chats" onClick={() => setSide(!side)}><Icon name="panel" size={21} /></button>
            <span className="drawer-bot"><AiMark size={36} /></span>
            <div><b>AI Tutor</b><span>Only from CME material</span></div>
            <button type="button" className="icon-btn" aria-label="Close AI Tutor" onClick={() => setOpen(false)}><Icon name="x" size={20} /></button>
          </header>
          {usage && <UsageNote u={usage} />}
          <div className="tutor-body">
            <nav id="past-chats" className="chat-side" aria-label="Past chats" inert={!side}><div>
              <button type="button" className="btn-ghost" onClick={newChat} disabled={locked || pending}><Icon name="plus" size={17} />New chat</button>
              <h3>Past chats</h3>
              {locked ? <p>Your conversations are kept here.</p> : past === null ? <p role="status"><i className="spin" />Loading…</p> : past.length === 0 ? <p>Your conversations are kept here.</p> : (
                <ul className="past-list">{past.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => openPast(c.id)} disabled={pending} aria-current={c.id === conv ? "true" : undefined}>
                    <span>{c.title}</span><small>{new Date(c.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" })}</small></button></li>))}
                </ul>)}
            </div></nav>
            {locked ? <>
              <div className="chat-log locked-tutor">
                <h3>Ask about anything in your notes</h3>
                <p className="muted">Short answers from CME material only, with the source. In English, Roman Urdu or Urdu.</p>
                <Link className="btn-link block" href="/plans" onClick={() => setOpen(false)}><Icon name="lock" size={16} />Part of the paid plans. See plans</Link>
              </div>
              <div className="chat-input"><div className="chat-row"><input disabled placeholder="Ask about a CME topic" aria-label="Your question, on paid plans" /><button type="button" className="send" aria-label="Send" disabled><Icon name="lock" size={17} /></button></div></div>
            </> : <>
              <div className="chat-log" aria-live="polite">
                {!configured && <p className="notice">The AI Tutor is not available yet. Everything else on CME works as normal.</p>}
                {hl && (
                  <div className="hl-card">
                    <span className="eyebrow">From your notes</span>
                    <blockquote>{hl.text}</blockquote>
                    <div className="chips">{H_LABEL.map(([k, l]) => <button key={k} type="button" className="chip" disabled={disabled} onClick={() => send("", { mode: k })}>{l}</button>)}</div>
                    <button type="button" className="link-btn small" onClick={() => setHl(null)}>Ask something else instead</button>
                  </div>
                )}
                {msgs.length === 0 && !hl && configured && (
                  <div className="chat-empty">
                    <h3>What are you stuck on?</h3>
                    <p className="muted">Write in English, Roman Urdu or Urdu. The answer comes back the same way, with its source.</p>
                    <div className="chips">{STARTERS.map((x) => <button key={x} type="button" className="chip" onClick={() => { setText(x); input.current?.focus(); }}>{`${x.trim()}…`}</button>)}</div>
                  </div>)}
                {msgs.map((x, i) => (
                  <div key={i} className="chat-turn">
                    <div className="bubble-q">{x.q}</div>
                    {x.a != null || x.error ? <Answer m={x} /> : <div className="bubble-a typing" aria-label="Thinking"><i /><i /><i /></div>}
                  </div>
                ))}
                <div ref={end} />
              </div>
              <form className="chat-input" onSubmit={(e) => { e.preventDefault(); const q = text.trim(); if (q.length >= 2) send(q, hl ? { mode: "followup" } : undefined); }}>
                <div className="chat-modes" role="radiogroup" aria-label="Answer length">
                  {MODE_LABEL.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={mode === k} className="chip" onClick={() => setMode(k)}>{l}</button>)}
                </div>
                <div className="chat-row">
                  <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={hl ? "Ask about the highlighted text" : "Ask about a CME topic"} aria-label="Your question" disabled={disabled} />
                  <button className="send" aria-label="Send" disabled={disabled || text.trim().length < 2}><Icon name="arrow" size={18} /></button>
                </div>
              </form>
            </>}
          </div>
        </m.aside>
      )}</AnimatePresence>
    </>
  );
}

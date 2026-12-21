"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { askAction, conversationAction, explainAction, historyAction, usageAction, type PastChat } from "@/lib/ai/actions";
import type { AskReply, Source, UsageView } from "@/lib/ai/tutor";
import type { HighlightMode, Mode } from "@/lib/ai/prompt";
import { DoctorRobot } from "./DoctorRobot";
import { Icon } from "./Icon";

type Msg = { q: string; a?: string | null; refused?: boolean; sources?: Source[]; error?: string };
type Highlight = { text: string; from: string };
type Explain = { sessionId: string; mcqId: string; publicId: string };
export type TutorRequest = { highlight?: Highlight; explain?: Explain };

const MODE_LABEL: [Mode, string][] = [["normal", "Normal"], ["short", "Short"], ["detail", "Detail"], ["exam", "Exam points"]];
const H_LABEL: [HighlightMode, string][] = [["simple", "Explain simply"], ["exam", "Exam points"], ["example", "Give an example"]];
const PLAN_LABEL = { free: "Free", monthly: "Monthly", yearly: "Yearly" } as const;
const TODAY = { plenty: "Plenty left today", low: "Running low today", done: "Done for today" } as const;
const UUID = /^[0-9a-f-]{36}$/;

/** Opens the one AI Tutor panel from anywhere: sidebar, Highlight Ask AI (also inside the Tutor-mode notes frame), Explain my mistake. */
export function openTutor(req: TutorRequest = {}) {
  const target = window.parent !== window ? window.parent : window;
  target.postMessage({ type: "cme:tutor", ...req }, window.location.origin);
}

function Answer({ m }: { m: Msg }) {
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

/** Usage in words, never numbers. Daily limit is soft (more comes from the month), monthly is hard. */
function UsageNote({ u }: { u: UsageView }) {
  const more = u.plan === "monthly" ? " Yearly gives you more." : "";
  return (
    <div className="chat-usage">
      <div><b>{PLAN_LABEL[u.plan]} plan</b><span className={`usage-pill ${u.month === "done" ? "done" : u.today}`}>{u.month === "done" ? "Done for this month" : TODAY[u.today]}</span></div>
      {u.month === "done" ? <p className="small" style={{ margin: 0 }}>That&apos;s it for this month — your AI Tutor resets on the 1st (Pakistan time).{more}</p>
        : u.today === "done" ? <p className="small" style={{ margin: 0 }}>That&apos;s it for today — it resets tomorrow.{more} Need one more now? You can still ask; it comes from this month&apos;s allowance.</p>
        : u.month === "low" ? <p className="small" style={{ margin: 0 }}>This month&apos;s AI Tutor is running low. It resets on the 1st.{more}</p> : null}
    </div>
  );
}

/** Paid plans: the floating doctor opens this small chat panel (not a page). Free never reaches it (Robot links to Plans). */
export function TutorPanel({ showButton = true }: { showButton?: boolean }) {
  const path = usePathname();
  const topicId = /^\/topic\/([0-9a-f-]{36})/.exec(path)?.[1] ?? null;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [configured, setConfigured] = useState(true);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [past, setPast] = useState<PastChat[] | null>(null);
  const [mode, setMode] = useState<Mode>("normal");
  const [text, setText] = useState("");
  const [conv, setConv] = useState<string | null>(null);
  const [hl, setHl] = useState<Highlight | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  const apply = useCallback((q: string, r: AskReply) => {
    setMsgs((m) => [...m.slice(0, -1), r.ok ? { q, a: r.answer, refused: r.refused, sources: r.sources } : { q, error: r.error }]);
    if (r.usage) setUsage(r.usage);
    if (r.ok) { setConv(r.conversationId); setPast(null); }
  }, []);

  const explain = useCallback((e: Explain) => {
    const q = `Explain my mistake — ${e.publicId}`;
    setHl(null); setConv(null); setMsgs([{ q }]);
    start(async () => apply(q, await explainAction(e.sessionId, e.mcqId)));
  }, [apply]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "cme:tutor") return;
      setOpen(true); setView("chat");
      const h = e.data.highlight, x = e.data.explain;
      if (h && typeof h.text === "string" && typeof h.from === "string") setHl({ text: h.text.slice(0, 1500), from: h.from.slice(0, 120) });
      else if (x && UUID.test(String(x.sessionId)) && UUID.test(String(x.mcqId))) explain({ sessionId: x.sessionId, mcqId: x.mcqId, publicId: String(x.publicId ?? "MCQ").slice(0, 20) });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [explain]);

  useEffect(() => {
    if (!open) return;
    if (!loaded.current) { loaded.current = true; usageAction().then((r) => { setUsage(r.usage); setConfigured(r.configured); }); }
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open]);
  useEffect(() => { if (view === "history" && past === null) historyAction().then(setPast); }, [view, past]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, pending, open, view]);

  const send = (q: string, h?: { mode: HighlightMode }) => {
    const shown = h && hl ? `${H_LABEL.find(([k]) => k === h.mode)?.[1] ?? "Ask"}: “${hl.text.slice(0, 140)}${hl.text.length > 140 ? "…" : ""}”${q ? " — " + q : ""}` : q;
    setMsgs((m) => [...m, { q: shown }]); setText("");
    start(async () => apply(shown, await askAction({ question: q, mode, topicId, conversationId: conv, highlight: h && hl ? { from: hl.from, text: hl.text, mode: h.mode } : null })));
  };
  const openPast = (id: string) => start(async () => {
    const turns = await conversationAction(id);
    setMsgs(turns.map((t) => ({ q: t.q, a: t.a ?? "", refused: t.refused, sources: t.sources })));
    setConv(id); setHl(null); setView("chat");
  });
  const newChat = () => { setMsgs([]); setConv(null); setHl(null); setView("chat"); };
  const monthDone = usage?.month === "done";
  const disabled = pending || !configured || monthDone;

  return (
    <>
      {showButton && !open && <button type="button" className="robot" aria-label="Open AI Tutor" title="AI Tutor" onClick={() => setOpen(true)}><DoctorRobot /></button>}
      {open && (
        <aside className="tutor-panel" role="dialog" aria-label="AI Tutor">
          <header className="drawer-head">
            <span className="drawer-bot"><DoctorRobot size={34} /></span>
            <div><b>AI Tutor</b><span>Answers only from CME material</span></div>
            <button type="button" className="icon-btn" aria-label="New chat" title="New chat" onClick={newChat}><Icon name="plus" size={19} /></button>
            <button type="button" className="icon-btn" aria-label="Past conversations" title="Past conversations" aria-pressed={view === "history"} onClick={() => setView(view === "history" ? "chat" : "history")}><Icon name="clock" size={19} /></button>
            <button type="button" className="icon-btn" aria-label="Close AI Tutor" onClick={() => setOpen(false)}><Icon name="x" size={20} /></button>
          </header>
          {usage && <UsageNote u={usage} />}
          {view === "history" ? (
            <div className="chat-log" aria-label="Past conversations">
              <b>Past conversations</b>
              {past === null ? <p className="muted">Loading…</p> : past.length === 0 ? <p className="muted">No past conversations yet.</p> : (
                <ul className="past-list">{past.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => openPast(c.id)} aria-current={c.id === conv ? "true" : undefined}>
                    <span>{c.title}</span><small>{new Date(c.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" })}</small></button></li>))}
                </ul>)}
            </div>
          ) : (
            <div className="chat">
              <div className="chat-log" aria-live="polite">
                {!configured && <p className="notice">The AI Tutor is not available yet. Everything else on CME works as normal.</p>}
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
                    {m.a != null || m.error ? <Answer m={m} /> : <div className="bubble-a typing" aria-label="Thinking"><i /><i /><i /></div>}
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
          )}
        </aside>
      )}
    </>
  );
}

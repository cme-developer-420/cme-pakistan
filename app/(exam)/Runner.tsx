"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";
import { answerTutor, finishSession, reportMcq, savePracticeAnswer, setMark, toggleBookmarkQuiet } from "@/lib/student/session-actions";
import { saveMockAnswer, submitMock } from "@/lib/student/mock-actions";
import { Icon } from "@/components/Icon";
import { TutorPanel, openTutor } from "@/components/TutorPanel";

type Mode = "tutor" | "practice" | "mock";
type Revealed = Record<string, { key: Key; chosen: string }>;
export type RunnerProps = {
  sessionId: string; mode: Mode; items: QItem[]; initial: Record<string, AnswerState>; revealed: Revealed;
  bookmarked: string[]; flagged: string[]; startedAgoMs: number; remainingMs: number | null; exitHref: string; aiLocked?: boolean; topics?: Record<string, string>;
};

const fmt = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? h + ":" : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`; };

const CONFIDENCE = ["Not sure", "Fairly sure", "Sure"];
const NOT_SAVED = "That was not saved. Check your connection and choose it again.";

const secondsSince = (t: number) => Math.round((performance.now() - t) / 1000);

export function Runner(p: RunnerProps) {
  const [idx, setIdx] = useState(() => { const i = p.items.findIndex((q) => !p.initial[q.id]?.o); return i < 0 ? 0 : i; });
  const [answers, setAnswers] = useState(p.initial);
  const [revealed, setRevealed] = useState<Revealed>(p.revealed);
  const [marks, setMarks] = useState(new Set(p.bookmarked));
  const [flags, setFlags] = useState(new Set(p.flagged));
  const [conf, setConf] = useState<number | undefined>();
  const [view, setView] = useState<"q" | "p" | "n">("q");
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesTab, setNotesTab] = useState<"lecture" | "textbook">("lecture");
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean; n: number } | null>(null); // short feedback for save actions
  const [reporting, setReporting] = useState(false);
  const [explained, setExplained] = useState<Set<string>>(new Set()); // asked once: the answer is in the AI Tutor panel
  const [pending, start] = useTransition();
  const t0 = useRef(0), qStart = useRef(0);
  const [now, setNow] = useState(0);
  const q = p.items[idx];
  const isMock = p.mode === "mock", isTutor = p.mode === "tutor";

  useEffect(() => { t0.current = performance.now(); qStart.current = performance.now(); const t = setInterval(() => setNow(performance.now() - t0.current), 1000); return () => clearInterval(t); }, []);
  const go = (i: number) => { qStart.current = performance.now(); setIdx(i); setConf(undefined); setReporting(false); setMsg(""); };
  useEffect(() => { // leaving/refresh warning in a mock; the server keeps answers and the deadline
    if (!isMock) return; const h = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h);
  }, [isMock]);

  const remaining = p.remainingMs !== null ? p.remainingMs - now : null;
  const submitting = useRef(false);
  const finish = useCallback(() => { if (submitting.current) return; submitting.current = true; start(() => { (isMock ? submitMock(p.sessionId) : finishSession(p.sessionId)); }); }, [isMock, p.sessionId]);
  useEffect(() => { if (isMock && remaining !== null && remaining <= 0) finish(); }, [isMock, remaining, finish]);

  const say = (text: string, bad?: boolean) => setNote((x) => ({ text, bad, n: (x?.n ?? 0) + 1 }));
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), note.bad ? 6000 : 2600); return () => clearTimeout(t); }, [note]);

  const seconds = () => secondsSince(qStart.current);
  /** Before answering: kept with the coming answer. After answering (Practice/Mock): saved at once with the answer already given. */
  const pickConfidence = (v: number) => {
    setConf(v);
    const o = answers[q.id]?.o; if (!o || isTutor) return;
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], c: v } }));
    start(async () => {
      const r = isMock ? await saveMockAnswer(p.sessionId, q.id, o, null, { seconds: 0, confidence: v }) : await savePracticeAnswer(p.sessionId, q.id, o, { seconds: 0, confidence: v });
      say(r.ok ? `Saved: ${CONFIDENCE[v - 1].toLowerCase()}` : NOT_SAVED, !r.ok);
    });
  };
  const choose = (optionId: string) => {
    if (isTutor && revealed[q.id]) return;
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], o: optionId, c: conf ?? a[q.id]?.c } }));
    setSaving("saving");
    start(async () => {
      if (isTutor) {
        const r = await answerTutor(p.sessionId, q.id, optionId, { seconds: seconds(), confidence: conf });
        if (r.error || !r.key) { setSaving("error"); setMsg(r.error ?? "Could not check the answer."); setAnswers((a) => { const c = { ...a }; delete c[q.id]; return c; }); return; }
        setRevealed((x) => ({ ...x, [q.id]: { key: r.key!, chosen: r.chosen ?? optionId } }));
      } else if (isMock) {
        const r = await saveMockAnswer(p.sessionId, q.id, optionId, null, { seconds: seconds(), confidence: conf });
        if (!r.ok) { setSaving("error"); if (r.expired) finish(); else say(NOT_SAVED, true); return; }
      } else {
        const r = await savePracticeAnswer(p.sessionId, q.id, optionId, { seconds: seconds(), confidence: conf });
        if (!r.ok) { setSaving("error"); say(NOT_SAVED, true); return; }
      }
      setSaving("saved");
    });
  };
  const toggleFlag = () => {
    const on = !flags.has(q.id); setFlags((f) => { const n = new Set(f); on ? n.add(q.id) : n.delete(q.id); return n; });
    start(async () => { if (isMock) await saveMockAnswer(p.sessionId, q.id, null, on); else await setMark(p.sessionId, q.id, "flag", on); });
  };
  const toggleMark = () => start(async () => { const r = await toggleBookmarkQuiet(q.id); setMarks((m) => { const n = new Set(m); r.on ? n.add(q.id) : n.delete(q.id); return n; }); say(r.error ?? (r.on ? "Saved to Bookmarks" : "Removed from Bookmarks"), !!r.error); });
  const openNotes = () => {
    setNotesOpen(true); setView("n");
    if (!revealed[q.id] && !answers[q.id]?.o) { setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], a: 1 } })); start(async () => { await setMark(p.sessionId, q.id, "assisted", true); }); }
  };

  const status = (id: string) => {
    const a = answers[id]; const r = revealed[id];
    if (isTutor && r) return r.chosen === r.key.correctId ? "correct" : "wrong";
    return a?.o ? "answered" : "unanswered";
  };
  const answeredCount = p.items.filter((i) => answers[i.id]?.o).length;
  const rev = revealed[q?.id];
  const chosen = rev?.chosen ?? answers[q?.id]?.o;
  const palette = useMemo(() => p.items.map((it, i) => ({ id: it.id, n: i + 1 })), [p.items]);
  if (!q) return <p style={{ padding: 24 }}>No questions available.</p>;

  return (
    <div className="runner" data-mode={p.mode} data-view={view} data-notes={notesOpen ? "1" : "0"}>
      <header className="runner-bar">
        <a className="btn-ghost" href={p.exitHref} onClick={(e) => { if (!confirm(isMock ? "Leave this exam? Your answers are saved and the timer keeps running." : "Leave this session? Your progress is saved.")) e.preventDefault(); }}>Leave</a>
        <span className="mode-tag hide-m">{isMock ? "Mock exam" : isTutor ? "Tutor mode" : "Practice mode"}</span>
        <span className="grow" />
        {isMock && <span className="muted small hide-m" aria-live="polite">{saving === "saving" ? "Saving…" : saving === "saved" ? "All answers saved" : saving === "error" ? "Not saved. Check your connection." : ""}</span>}
        <span className={`runner-timer${isMock && remaining !== null && remaining < 60000 ? " low" : ""}`} aria-live="off"><Icon name="clock" size={16} />{isMock && remaining !== null ? <>{fmt(remaining)} left</> : fmt(p.startedAgoMs + now)}</span>
        <button className="btn-ghost finish" disabled={pending} onClick={() => { if (confirm(isMock ? `Submit the exam? ${p.items.length - answeredCount} questions are unanswered.` : "Finish this session and see your results?")) finish(); }}>{isMock ? "Submit exam" : "Finish"}</button>
      </header>
      <div className="runner-views" role="tablist" aria-label="Views">
        <button role="tab" aria-selected={view === "q"} onClick={() => setView("q")}>Question</button>
        <button role="tab" aria-selected={view === "p"} onClick={() => setView("p")}>Palette</button>
        {isTutor && notesOpen && <button role="tab" aria-selected={view === "n"} onClick={() => setView("n")}>Notes</button>}
      </div>

      <aside className="runner-palette" aria-label="Question palette">
        <h2>Questions</h2>
        <div className="pal-progress">
          <div className="row"><span><b>{answeredCount}</b> of {p.items.length} answered</span></div>
          <div className="bar"><i style={{ width: `${(answeredCount / p.items.length) * 100}%` }} /></div>
        </div>
        <ul className="legend">
          {isTutor && <><li><i className="pal correct" />Correct</li><li><i className="pal wrong" />Wrong</li></>}
          {!isTutor && <li><i className="pal answered" />Answered</li>}
          <li><i className="pal current" />Current</li><li><i className="pal unanswered" />Not answered</li>
          <li><Icon name="flag" size={14} />Flagged</li>{!isMock && <li><Icon name="bookmark" size={14} />Bookmarked</li>}
        </ul>
        <div className="palette-grid">{palette.map((x) => (
          <button key={x.id} className={`pal ${status(x.id)}${x.id === q.id ? " current" : ""}${flags.has(x.id) ? " flagged" : ""}${marks.has(x.id) ? " marked" : ""}`} onClick={() => { go(x.n - 1); setView("q"); }} aria-label={`Question ${x.n}, ${status(x.id)}${flags.has(x.id) ? ", flagged" : ""}${marks.has(x.id) ? ", bookmarked" : ""}`} aria-current={x.id === q.id}>{x.n}{flags.has(x.id) && <Icon name="flag" size={12} />}{marks.has(x.id) && <Icon name="bookmark" size={12} />}</button>))}
        </div>
        {isTutor && answeredCount > 0 && <div className="pal-tally">
            <span><b style={{ color: "var(--ok)" }}>{p.items.filter((i) => status(i.id) === "correct").length}</b>Correct</span>
            <span><b style={{ color: "var(--danger)" }}>{p.items.filter((i) => status(i.id) === "wrong").length}</b>Wrong</span>
          <span><b>{p.items.length - answeredCount}</b>Left</span>
        </div>}
      </aside>

      <main className="runner-main"><div className="q-card">
        <div className="q-meta"><span className="q-chip">Question {idx + 1} of {p.items.length}</span><span className="mcq-id" title="Quote this ID when reporting a problem">{q.publicId}</span></div>
        <p className="q-stem">{q.stem}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {q.imageUrl && <img src={q.imageUrl} alt="Figure for this question" loading="lazy" style={{ maxWidth: "100%", borderRadius: 12 }} />}
        <div role="radiogroup" aria-label="Options" className="opts">
          {q.options.map((o) => {
            const k = rev?.key; const isChosen = chosen === o.id;
            const cls = k ? (o.id === k.correctId ? "opt correct" : isChosen ? "opt wrong" : "opt") : isChosen ? "opt chosen" : "opt";
            return (
              <div key={o.id}>
                <button role="radio" aria-checked={isChosen} className={cls} disabled={isTutor && !!rev} onClick={() => choose(o.id)}
                  onKeyDown={(e) => { if (e.key >= "1" && e.key <= "5") { const t = q.options[Number(e.key) - 1]; if (t) choose(t.id); } }}>
                  <b>{o.label}</b><span style={{ flex: 1 }}>{o.text}</span>
                  {k && o.id === k.correctId && <Icon name="check" size={20} />}{k && isChosen && o.id !== k.correctId && <Icon name="x" size={20} />}
                </button>
                {k && <p className="why"><b>{o.id === k.correctId ? "Why this is right. " : "Why not. "}</b>{k.explanations[o.id]}</p>}
              </div>);
          })}
        </div>
        {isTutor && rev ? !!answers[q.id]?.c && <p className="conf">You said: {CONFIDENCE[answers[q.id].c! - 1].toLowerCase()}. It is saved with your answer.</p> : (
          <div className="conf" role="group" aria-label="How sure are you?">
            <span><b>How sure are you?</b> {isTutor ? "Optional. Pick this before your answer; you will see it next to your result." : "Optional. You will see it next to your result."}</span>
            <span className="chips">{CONFIDENCE.map((l, i) => <button key={l} type="button" aria-pressed={(conf ?? answers[q.id]?.c) === i + 1} className="chip" onClick={() => pickConfidence(i + 1)}>{l}</button>)}</span>
          </div>)}
        {isTutor && !rev && saving === "saving" && answers[q.id]?.o && <p className="muted small" role="status" style={{ margin: "16px 0 0" }}>Checking your answer</p>}
        {rev && <p className={`verdict${rev.chosen === rev.key.correctId ? " ok" : ""}`} role="status">{rev.chosen === rev.key.correctId ? "You chose the correct answer." : `You chose ${q.options.find((o) => o.id === rev.chosen)?.label ?? "another option"}. The correct answer is ${q.options.find((o) => o.id === rev.key.correctId)?.label ?? "marked above"}.`}</p>}
        {isTutor && rev && rev.chosen !== rev.key.correctId && (
          p.aiLocked
            ? <a className="btn-ghost explain-btn" href="/plans"><Icon name="lock" size={16} /> AI explanation is on paid plans</a>
            : explained.has(q.id)
              ? <button className="btn-ghost explain-btn" onClick={() => openTutor()}><Icon name="bot" size={16} /> Show the explanation in AI Tutor</button>
              : <button className="btn-ghost explain-btn" onClick={() => {
                  setExplained((x) => new Set(x).add(q.id));
                  openTutor({ explain: { sessionId: p.sessionId, mcqId: q.id, publicId: q.publicId } });
                }}><Icon name="bot" size={16} /> Explain my mistake with AI</button>
        )}
        {msg && <p className="error" role="alert">{msg}</p>}
        <div className="q-actions">
          <button className="btn-ghost" disabled={idx === 0} onClick={() => go(idx - 1)}><Icon name="back" size={16} /> Previous</button>
          <button className="btn-ghost" aria-pressed={flags.has(q.id)} onClick={toggleFlag}><Icon name="flag" size={16} /> {flags.has(q.id) ? "Flagged" : "Flag"}</button>
          {!isMock && <button className="btn-ghost" aria-pressed={marks.has(q.id)} onClick={toggleMark}><Icon name="bookmark" size={16} /> {marks.has(q.id) ? "Bookmarked" : "Bookmark"}</button>}
          {!isMock && <button className="btn-ghost" onClick={() => setReporting(!reporting)}><Icon name="alert" size={16} /> Report</button>}
          <span className="grow" />
          <button className="btn-primary" disabled={idx === p.items.length - 1} onClick={() => go(idx + 1)}>Next <Icon name="arrow" size={16} /></button>
        </div>
        {reporting && (
          <form className="form card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); start(async () => { const r = await reportMcq(q.id, String(f.get("reason"))); setMsg(r.ok ? `Thank you. We have your report on ${q.publicId}.` : r.error ?? ""); if (r.ok) setReporting(false); }); }}>
            <label>What is wrong with {q.publicId}?<textarea name="reason" required maxLength={1000} /></label><button className="btn-primary">Send report</button></form>)}
        {isTutor && notesOpen === false && <button className="btn-ghost open-notes-m" onClick={openNotes}><Icon name="book" size={16} /> {rev && p.topics?.[q.topicId] ? `Read about this: ${p.topics[q.topicId]}` : "Open notes"}</button>}
      </div></main>

      {isTutor && (
        <aside className="runner-notes" aria-label="Notes">
          {!notesOpen ? (
            <div className="notes-closed">
              <h2>{rev ? "Read about this" : "Notes"}</h2>
              <p className="muted" style={{ margin: 0 }}>{rev ? p.topics?.[q.topicId] ?? "The notes of this topic" : "Opening them before you answer counts as help."}</p>
              <button className="btn-ghost" onClick={openNotes}><Icon name="book" size={18} /> Open notes</button></div>
          ) : (
            <div className="notes-open">
              <div className="tabs" role="tablist"><button role="tab" aria-selected={notesTab === "lecture"} onClick={() => setNotesTab("lecture")} className="chip">Lecture notes</button><button role="tab" aria-selected={notesTab === "textbook"} onClick={() => setNotesTab("textbook")} className="chip">Textbook notes</button><button className="chip" onClick={() => { setNotesOpen(false); setView("q"); }}>Close</button></div>
              <iframe key={`${q.topicId}-${notesTab}`} title="Notes" src={`/read/topic/${q.topicId}?kind=${notesTab}&embed=1&mcq=${q.id}`} className="notes-frame" />
            </div>)}
        </aside>)}
      <div className="toast-area" role="status">{note && <span key={note.n} className={`toast${note.bad ? " bad" : ""}`}><Icon name={note.bad ? "alert" : "check"} size={16} />{note.text}</span>}</div>
      {isTutor && !p.aiLocked && <TutorPanel showButton={false} />}
    </div>
  );
}

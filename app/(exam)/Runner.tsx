"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";
import { answerTutor, finishSession, reportMcq, savePracticeAnswer, setMark, toggleBookmarkQuiet } from "@/lib/student/session-actions";
import { saveMockAnswer, submitMock } from "@/lib/student/mock-actions";

type Mode = "tutor" | "practice" | "mock";
type Revealed = Record<string, { key: Key; chosen: string }>;
export type RunnerProps = {
  sessionId: string; mode: Mode; items: QItem[]; initial: Record<string, AnswerState>; revealed: Revealed;
  bookmarked: string[]; flagged: string[]; startedAgoMs: number; remainingMs: number | null; exitHref: string;
};

const fmt = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? h + ":" : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`; };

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
  const [reporting, setReporting] = useState(false);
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

  const seconds = () => secondsSince(qStart.current);
  const choose = (optionId: string) => {
    if (isTutor && revealed[q.id]) return;
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], o: optionId, c: conf } }));
    setSaving("saving");
    start(async () => {
      if (isTutor) {
        const r = await answerTutor(p.sessionId, q.id, optionId, { seconds: seconds(), confidence: conf });
        if (r.error || !r.key) { setSaving("error"); setMsg(r.error ?? "Could not check the answer."); setAnswers((a) => { const c = { ...a }; delete c[q.id]; return c; }); return; }
        setRevealed((x) => ({ ...x, [q.id]: { key: r.key!, chosen: r.chosen ?? optionId } }));
      } else if (isMock) {
        const r = await saveMockAnswer(p.sessionId, q.id, optionId, null, { seconds: seconds(), confidence: conf });
        if (!r.ok) { setSaving("error"); if (r.expired) finish(); return; }
      } else await savePracticeAnswer(p.sessionId, q.id, optionId, { seconds: seconds(), confidence: conf });
      setSaving("saved");
    });
  };
  const toggleFlag = () => {
    const on = !flags.has(q.id); setFlags((f) => { const n = new Set(f); on ? n.add(q.id) : n.delete(q.id); return n; });
    start(async () => { if (isMock) await saveMockAnswer(p.sessionId, q.id, null, on); else await setMark(p.sessionId, q.id, "flag", on); });
  };
  const toggleMark = () => start(async () => { const r = await toggleBookmarkQuiet(q.id); setMarks((m) => { const n = new Set(m); r.on ? n.add(q.id) : n.delete(q.id); return n; }); });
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
        <strong>{answeredCount} of {p.items.length} answered</strong>
        <span className="runner-timer" aria-live="off">{isMock && remaining !== null ? <>⏱ {fmt(remaining)} left</> : <>⏱ {fmt(p.startedAgoMs + now)}</>}</span>
        {isMock && <span className="muted" aria-live="polite">{saving === "saving" ? "Saving…" : saving === "saved" ? "Saved ✓" : saving === "error" ? "Not saved — check connection" : ""}</span>}
        <button className="btn-primary" style={{ padding: "0 18px", marginLeft: "auto" }} disabled={pending} onClick={() => { if (confirm(isMock ? `Submit the exam? ${p.items.length - answeredCount} questions are unanswered.` : "Finish this session and see your results?")) finish(); }}>{isMock ? "Submit exam" : "Finish"}</button>
      </header>
      <div className="runner-views" role="tablist" aria-label="Views">
        <button role="tab" aria-selected={view === "q"} onClick={() => setView("q")}>Question</button>
        <button role="tab" aria-selected={view === "p"} onClick={() => setView("p")}>Palette</button>
        {isTutor && notesOpen && <button role="tab" aria-selected={view === "n"} onClick={() => setView("n")}>Notes</button>}
      </div>

      <aside className="runner-palette" aria-label="Question palette">
        <div className="palette-grid">{palette.map((x) => (
          <button key={x.id} className={`pal ${status(x.id)}${x.id === q.id ? " current" : ""}${flags.has(x.id) ? " flagged" : ""}${marks.has(x.id) ? " marked" : ""}`} onClick={() => { go(x.n - 1); setView("q"); }} aria-label={`Question ${x.n}, ${status(x.id)}${flags.has(x.id) ? ", flagged" : ""}${marks.has(x.id) ? ", bookmarked" : ""}`} aria-current={x.id === q.id}>{x.n}</button>))}
        </div>
        <ul className="legend">
          <li><i className="pal answered" /> Answered</li>
          {isTutor && <><li><i className="pal correct" /> Correct</li><li><i className="pal wrong" /> Wrong</li></>}
          <li><i className="pal unanswered" /> Not answered</li><li><i className="pal flagged" /> Flagged (⚑)</li>{!isMock && <li><i className="pal marked" /> Bookmarked (★)</li>}
        </ul>
      </aside>

      <main className="runner-main">
        <div className="q-meta"><span>Question {idx + 1} of {p.items.length}</span><span className="mcq-id" title="Quote this ID when reporting a problem">{q.publicId}</span></div>
        <p className="q-stem">{q.stem}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {q.imageUrl && <img src={q.imageUrl} alt="Figure for this question" loading="lazy" style={{ maxWidth: "100%", borderRadius: 12 }} />}
        {!(isTutor && rev) && (
          <div className="conf" role="group" aria-label="How sure are you? (optional)">
            <span className="muted">How sure are you?</span>
            {[["Not sure", 1], ["Fairly sure", 2], ["Sure", 3]].map(([l, v]) => <button key={v} type="button" aria-pressed={(answers[q.id]?.c ?? conf) === v} className="chip" onClick={() => setConf(v as number)}>{l}</button>)}
          </div>)}
        <div role="radiogroup" aria-label="Options" className="opts">
          {q.options.map((o, i) => {
            const k = rev?.key; const isChosen = chosen === o.id;
            const cls = k ? (o.id === k.correctId ? "opt correct" : isChosen ? "opt wrong" : "opt") : isChosen ? "opt chosen" : "opt";
            return (
              <div key={o.id}>
                <button role="radio" aria-checked={isChosen} className={cls} disabled={isTutor && !!rev} onClick={() => choose(o.id)}
                  onKeyDown={(e) => { if (e.key >= "1" && e.key <= "5") { const t = q.options[Number(e.key) - 1]; if (t) choose(t.id); } }}>
                  <b>{o.label}.</b> <span>{o.text}</span>
                </button>
                {k && <p className="why"><b>{o.id === k.correctId ? "Why this is correct: " : "Why not: "}</b>{k.explanations[o.id]}</p>}
                {i === q.options.length - 1 && null}
              </div>);
          })}
        </div>
        {msg && <p className="error" role="alert">{msg}</p>}
        <div className="q-actions">
          <button className="btn-ghost" disabled={idx === 0} onClick={() => go(idx - 1)}>Previous</button>
          <button className="btn-ghost" aria-pressed={flags.has(q.id)} onClick={toggleFlag}>⚑ {flags.has(q.id) ? "Flagged" : "Flag"}</button>
          {!isMock && <button className="btn-ghost" aria-pressed={marks.has(q.id)} onClick={toggleMark}>★ {marks.has(q.id) ? "Bookmarked" : "Bookmark"}</button>}
          {!isMock && <button className="btn-ghost" onClick={() => setReporting(!reporting)}>Report a problem</button>}
          <button className="btn-primary" style={{ padding: "0 22px", marginLeft: "auto" }} disabled={idx === p.items.length - 1} onClick={() => go(idx + 1)}>Next</button>
        </div>
        {reporting && (
          <form className="form card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); start(async () => { const r = await reportMcq(q.id, String(f.get("reason"))); setMsg(r.ok ? `Thank you — reported ${q.publicId}.` : r.error ?? ""); if (r.ok) setReporting(false); }); }}>
            <label>What is wrong with {q.publicId}?<textarea name="reason" required maxLength={1000} /></label><button className="btn-primary">Send report</button></form>)}
        {isTutor && notesOpen === false && <button className="btn-ghost open-notes-m" onClick={openNotes}>Open notes</button>}
      </main>

      {isTutor && (
        <aside className="runner-notes" aria-label="Notes">
          {!notesOpen ? (
            <div className="notes-closed"><button className="btn-primary" style={{ padding: "0 22px" }} onClick={openNotes}>Open notes</button>
              <p className="muted">Notes stay closed until you ask for them. Opening them before you answer counts as help.</p></div>
          ) : (
            <div className="notes-open">
              <div className="tabs" role="tablist"><button role="tab" aria-selected={notesTab === "lecture"} onClick={() => setNotesTab("lecture")} className="chip">Lecture notes</button><button role="tab" aria-selected={notesTab === "textbook"} onClick={() => setNotesTab("textbook")} className="chip">Textbook notes</button><button className="chip" onClick={() => { setNotesOpen(false); setView("q"); }}>Close</button></div>
              <iframe key={`${q.topicId}-${notesTab}`} title="Notes" src={`/read/topic/${q.topicId}?kind=${notesTab}&embed=1&mcq=${q.id}`} className="notes-frame" />
            </div>)}
        </aside>)}
    </div>
  );
}

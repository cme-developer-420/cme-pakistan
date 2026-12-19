"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";
import { answerTutor, finishSession, reportMcq, savePracticeAnswer, setMark, toggleBookmarkQuiet } from "@/lib/student/session-actions";
import { saveMockAnswer, submitMock } from "@/lib/student/mock-actions";
import { Icon } from "@/components/Icon";
import { explainAction } from "@/lib/ai/actions";
import { Answer } from "@/components/TutorChat";
import type { Source } from "@/lib/ai/tutor";

type Mode = "tutor" | "practice" | "mock";
type Revealed = Record<string, { key: Key; chosen: string }>;
export type RunnerProps = {
  sessionId: string; mode: Mode; items: QItem[]; initial: Record<string, AnswerState>; revealed: Revealed;
  bookmarked: string[]; flagged: string[]; startedAgoMs: number; remainingMs: number | null; exitHref: string; aiLocked?: boolean;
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
  const [explained, setExplained] = useState<Record<string, { a?: string; refused?: boolean; sources?: Source[]; error?: string; loading?: boolean }>>({});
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
        <span className="mode-tag hide-m">{isMock ? "Mock exam" : isTutor ? "Tutor mode" : "Practice mode"}</span>
        <span className="grow" />
        {isMock && <span className="muted small hide-m" aria-live="polite">{saving === "saving" ? "Saving…" : saving === "saved" ? "Saved ✓" : saving === "error" ? "Not saved — check connection" : ""}</span>}
        <span className={`runner-timer${isMock && remaining !== null && remaining < 60000 ? " low" : ""}`} aria-live="off"><Icon name="clock" size={16} />{isMock && remaining !== null ? <>{fmt(remaining)} left</> : fmt(p.startedAgoMs + now)}</span>
        <button className="btn-primary" style={{ padding: "0 18px" }} disabled={pending} onClick={() => { if (confirm(isMock ? `Submit the exam? ${p.items.length - answeredCount} questions are unanswered.` : "Finish this session and see your results?")) finish(); }}>{isMock ? "Submit exam" : "Finish"}</button>
      </header>
      <div className="runner-views" role="tablist" aria-label="Views">
        <button role="tab" aria-selected={view === "q"} onClick={() => setView("q")}>Question</button>
        <button role="tab" aria-selected={view === "p"} onClick={() => setView("p")}>Palette</button>
        {isTutor && notesOpen && <button role="tab" aria-selected={view === "n"} onClick={() => setView("n")}>Notes</button>}
      </div>

      <aside className="runner-palette" aria-label="Question palette">
        <h2>Question palette</h2>
        <p className="sub">Attempts navigator</p>
        <div className="pal-progress">
          <div className="row"><span><b style={{ fontSize: 20 }}>{answeredCount}</b> of {p.items.length} questions</span><b style={{ color: "var(--teal-600)" }}>{Math.round((answeredCount / p.items.length) * 100)}%</b></div>
          <div className="bar"><i style={{ width: `${(answeredCount / p.items.length) * 100}%` }} /></div>
        </div>
        <ul className="legend">
          {isTutor && <><li><i className="pal correct" />Correct</li><li><i className="pal wrong" />Wrong</li></>}
          {!isTutor && <li><i className="pal answered" />Answered</li>}
          <li><i className="pal current" />Current</li><li><i className="pal unanswered" />Not answered</li>
          <li>⚑ Flagged</li>{!isMock && <li>★ Bookmarked</li>}
        </ul>
        <div className="palette-grid">{palette.map((x) => (
          <button key={x.id} className={`pal ${status(x.id)}${x.id === q.id ? " current" : ""}${flags.has(x.id) ? " flagged" : ""}${marks.has(x.id) ? " marked" : ""}`} onClick={() => { go(x.n - 1); setView("q"); }} aria-label={`Question ${x.n}, ${status(x.id)}${flags.has(x.id) ? ", flagged" : ""}${marks.has(x.id) ? ", bookmarked" : ""}`} aria-current={x.id === q.id}>{x.n}</button>))}
        </div>
        <div className="pal-tally">
          {isTutor ? (<>
            <span><b style={{ color: "var(--ok)" }}>{p.items.filter((i) => status(i.id) === "correct").length}</b>Correct</span>
            <span><b style={{ color: "var(--danger)" }}>{p.items.filter((i) => status(i.id) === "wrong").length}</b>Wrong</span>
          </>) : (<>
            <span><b>{answeredCount}</b>Answered</span>
            <span><b>{flags.size}</b>Flagged</span>
          </>)}
          <span><b>{p.items.length - answeredCount}</b>Left</span>
        </div>
        {isTutor && <p className="muted small" style={{ marginTop: 12 }}>In Tutor mode, explanations show after each answer.</p>}
      </aside>

      <main className="runner-main"><div className="q-card">
        <div className="q-meta"><span className="q-chip">Question {idx + 1} of {p.items.length}</span><span className="mcq-id" title="Quote this ID when reporting a problem">ID: {q.publicId}</span></div>
        <p className="q-stem">{q.stem}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {q.imageUrl && <img src={q.imageUrl} alt="Figure for this question" loading="lazy" style={{ maxWidth: "100%", borderRadius: 12 }} />}
        {!(isTutor && rev) && (
          <div className="conf" role="group" aria-label="How sure are you? (optional)">
            <span>How sure are you?</span>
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
                  <b>{o.label}</b><span style={{ flex: 1 }}>{o.text}</span>
                  {k && o.id === k.correctId && <Icon name="check" size={20} />}{k && isChosen && o.id !== k.correctId && <Icon name="x" size={20} />}
                </button>
                {k && <p className="why"><b>{o.id === k.correctId ? "Why this is correct: " : "Why not: "}</b>{k.explanations[o.id]}</p>}
                {i === q.options.length - 1 && null}
              </div>);
          })}
        </div>
        {rev && <p className={`notice${rev.chosen === rev.key.correctId ? " ok" : ""}`} style={{ marginTop: 16 }} role="status">{rev.chosen === rev.key.correctId ? "Correct — well done." : `Your answer: ${q.options.find((o) => o.id === rev.chosen)?.label ?? "—"} · Correct answer: ${q.options.find((o) => o.id === rev.key.correctId)?.label ?? "—"}`}</p>}
        {isTutor && rev && rev.chosen !== rev.key.correctId && (
          p.aiLocked
            ? <a className="btn-ghost explain-btn" href="/plans"><Icon name="lock" size={16} /> Explain with AI — paid plans</a>
            : explained[q.id] && !explained[q.id].loading
              ? <div className="explain-ai"><Answer m={{ q: "", ...explained[q.id] }} /></div>
              : <button className="btn-ghost explain-btn" disabled={!!explained[q.id]?.loading} onClick={() => {
                  const id = q.id; setExplained((x) => ({ ...x, [id]: { loading: true } }));
                  explainAction(p.sessionId, id).then((r) => setExplained((x) => ({ ...x, [id]: r.ok ? { a: r.answer, refused: r.refused, sources: r.sources } : { error: r.error } })));
                }}><Icon name="bot" size={16} /> {explained[q.id]?.loading ? "Explaining…" : "Explain my mistake with AI"}<span className="muted small"> · uses 1 AI question</span></button>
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
          <form className="form card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); start(async () => { const r = await reportMcq(q.id, String(f.get("reason"))); setMsg(r.ok ? `Thank you — reported ${q.publicId}.` : r.error ?? ""); if (r.ok) setReporting(false); }); }}>
            <label>What is wrong with {q.publicId}?<textarea name="reason" required maxLength={1000} /></label><button className="btn-primary">Send report</button></form>)}
        {isTutor && notesOpen === false && <button className="btn-ghost open-notes-m" onClick={openNotes}><Icon name="book" size={16} /> Open notes</button>}
      </div></main>

      {isTutor && (
        <aside className="runner-notes" aria-label="Notes">
          {!notesOpen ? (
            <div className="notes-closed">
              <span className="ill"><Icon name="book" size={28} /></span>
              <h2 style={{ fontSize: 18 }}>Lecture and textbook notes</h2>
              <p className="muted" style={{ margin: 0 }}>Notes for this question&apos;s topic stay closed until you ask for them. Opening them before you answer counts as help.</p>
              <button className="btn-primary" onClick={openNotes}><Icon name="book" size={18} /> Open notes</button></div>
          ) : (
            <div className="notes-open">
              <div className="tabs" role="tablist"><button role="tab" aria-selected={notesTab === "lecture"} onClick={() => setNotesTab("lecture")} className="chip">Lecture notes</button><button role="tab" aria-selected={notesTab === "textbook"} onClick={() => setNotesTab("textbook")} className="chip">Textbook notes</button><button className="chip" onClick={() => { setNotesOpen(false); setView("q"); }}>Close</button></div>
              <iframe key={`${q.topicId}-${notesTab}`} title="Notes" src={`/read/topic/${q.topicId}?kind=${notesTab}&embed=1&mcq=${q.id}`} className="notes-frame" />
            </div>)}
        </aside>)}
    </div>
  );
}

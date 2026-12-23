"use client";

import { SubmitButton } from "@/components/Form";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";
import { answerTutor, finishSession, reportMcq, savePracticeAnswer, setMark, toggleBookmarkQuiet } from "@/lib/student/session-actions";
import { saveMockAnswer, submitMock } from "@/lib/student/mock-actions";
import { Icon } from "@/components/Icon";
import { openTutor } from "@/components/TutorPanel";

type Mode = "tutor" | "practice" | "mock";
type Revealed = Record<string, { key: Key; chosen: string }>;
export type RunnerProps = {
  sessionId: string; mode: Mode; items: QItem[]; initial: Record<string, AnswerState>; revealed: Revealed;
  bookmarked: string[]; flagged: string[]; startedAgoMs: number; remainingMs: number | null; aiLocked?: boolean; places: Record<string, { mod: string; topic: string }>;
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
  const [skipped, setSkipped] = useState(() => { const end = p.items.findLastIndex((x) => p.initial[x.id]?.o); return new Set(p.items.slice(0, Math.max(0, end)).filter((x) => !p.initial[x.id]?.o).map((x) => x.id)); });
  const [conf, setConf] = useState<number | undefined>();
  const [view, setView] = useState<"q" | "p" | "n">("q");
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesTab, setNotesTab] = useState<"master" | "revision">("master");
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

  useEffect(() => { t0.current = performance.now(); const t = setInterval(() => setNow(performance.now() - t0.current), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { qStart.current = performance.now(); }, [idx]);
  const go = (i: number) => { setIdx(i); setConf(undefined); setReporting(false); setMsg(""); };
  const skip = () => { if (!answers[q.id]?.o) setSkipped((x) => new Set(x).add(q.id)); go(idx + 1); };
  useEffect(() => { // the sidebar and top bar stay on screen: leaving by one of their links is asked first
    if (isTutor) return;
    const h = (e: MouseEvent) => { const a = (e.target as Element).closest?.("a[href]"); if (a && !confirm(isMock ? "Leave this exam? Your answers are saved and the timer keeps running." : "Leave this session? Your answers are saved.")) { e.preventDefault(); e.stopPropagation(); } };
    document.addEventListener("click", h, true); return () => document.removeEventListener("click", h, true);
  }, [isMock, isTutor]);
  useEffect(() => { // leaving/refresh warning in a mock; the server keeps answers and the deadline
    if (!isMock) return; const h = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h);
  }, [isMock]);

  const remaining = p.remainingMs !== null ? p.remainingMs - now : null;
  const submitting = useRef(false), [ending, setEnding] = useState(false), [reported, sendReport] = useTransition();
  const finish = useCallback(() => { if (submitting.current) return; submitting.current = true; setEnding(true); start(() => { (isMock ? submitMock(p.sessionId) : finishSession(p.sessionId)); }); }, [isMock, p.sessionId]);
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
    const a = answers[id], r = revealed[id];
    if (isTutor && r) return r.chosen === r.key.correctId ? "correct" : "wrong";
    return a?.o ? (isTutor ? "todo" : "answered") : skipped.has(id) ? "skipped" : "todo";
  };
  const STATE: Record<ReturnType<typeof status>, [string, "check" | "x" | "skip" | null]> = { correct: ["Correct", "check"], wrong: ["Wrong", "x"], answered: ["Submitted", "check"], skipped: ["Skipped", "skip"], todo: ["Not attempted", null] };
  const tally = (s: ReturnType<typeof status>) => p.items.filter((i) => status(i.id) === s).length;
  const answeredCount = p.items.filter((i) => answers[i.id]?.o).length;
  const rev = revealed[q?.id];
  const chosen = rev?.chosen ?? answers[q?.id]?.o;
  if (!q) return <p className="none boxed">There are no questions in this session.</p>;
  const place = p.places[q.topicId], last = idx === p.items.length - 1;
  const modeName = isMock ? "Mock exam" : isTutor ? "Tutor mode" : "Practice mode";
  const end = () => { if (confirm(isMock ? `Submit the exam? ${p.items.length - answeredCount} questions have no answer.` : "Finish this session and see your results?")) finish(); };
  /** Practice and Mock keep the choice the moment it is made; this moves on to the next question without an answer. */
  const submit = () => { const n = p.items.length, next = Array.from({ length: n - 1 }, (_, i) => (idx + 1 + i) % n).find((i) => !answers[p.items[i].id]?.o); if (next === undefined) end(); else go(next); };
  const clock = <span className={`clock${isMock && remaining !== null && remaining < 60000 ? " low" : ""}`} aria-live="off"><Icon name="timer" size={22} /><span><small>{isMock ? "Time remaining" : "Time used"}</small><b>{fmt(isMock && remaining !== null ? remaining : p.startedAgoMs + now)}</b></span></span>;
  const finishBtn = <SubmitButton type="button" className="finish" busy={isMock ? "Submitting…" : "Finishing…"} waiting={ending} onClick={end}><Icon name="flag" size={18} />{isMock ? "Submit exam" : "Finish session"}</SubmitButton>;
  const icon = (name: "bookmark" | "flag" | "alert", on: boolean, label: string, act: () => void) => <button type="button" className="icon-btn" aria-pressed={on} aria-label={label} title={label} onClick={act}><Icon name={name} size={20} /></button>;

  return (
    <div className="runner" data-mode={p.mode} data-view={view} data-notes={notesOpen ? "1" : "0"}>
      {!isTutor && <div className="run-strip">
        <span className="run-mode"><Icon name={isMock ? "checkfile" : "target"} size={20} />{modeName}</span>
        <span className="run-count"><Icon name="file" size={20} /><span>Question <b>{idx + 1}</b> of <b>{p.items.length}</b></span></span>
        <span className="grow run-saved" aria-live="polite">{isMock && (saving === "saving" ? "Saving" : saving === "saved" ? "All answers saved" : saving === "error" ? "Not saved. Check your connection." : "")}</span>
        {clock}{finishBtn}
      </div>}
      <div className="runner-views" role="tablist" aria-label="Views">
        <button role="tab" aria-selected={view === "q"} onClick={() => setView("q")}>Question</button>
        <button role="tab" aria-selected={view === "p"} onClick={() => setView("p")}>Navigator</button>
        {isTutor && notesOpen && <button role="tab" aria-selected={view === "n"} onClick={() => setView("n")}>Notes</button>}
      </div>

      <aside className="runner-palette" aria-label="MCQ Navigator">
        <div className="nav-head"><Icon name="target" size={22} /><div><h2>MCQ Navigator</h2>{place && <small>{place.mod}</small>}</div>{isTutor && clock}</div>
        {isTutor && <div className="nav-prog"><div className="bar"><i style={{ width: `${(answeredCount / p.items.length) * 100}%` }} /></div><small>{`${answeredCount} of ${p.items.length}`}</small></div>}
        <div className="palette-grid">{p.items.map((it, i) => { const s = status(it.id), f = flags.has(it.id), b = marks.has(it.id); return (
          <button key={it.id} className={`pal ${s}${i === idx ? " current" : ""}`} onClick={() => { go(i); setView("q"); }} aria-label={`Question ${i + 1}, ${STATE[s][0].toLowerCase()}${f ? ", flagged" : ""}${b ? ", bookmarked" : ""}`} aria-current={i === idx}>
            {i + 1}{STATE[s][1] && <Icon name={STATE[s][1]!} size={14} />}{f && <i className="corner f"><Icon name="flag" size={11} /></i>}{b && <i className="corner b"><Icon name="bookmark" size={11} /></i>}</button>); })}</div>
        <ul className="legend">
          {(isTutor ? ["correct", "wrong", "skipped", "todo"] as const : ["answered", "skipped", "todo"] as const).map((s) => <li key={s}><i className={`pal ${s}`}>{STATE[s][1] && <Icon name={STATE[s][1]!} size={12} />}</i>{`${STATE[s][0]} (${tally(s)})`}</li>)}
          <li><i className="pal todo current" />{`Current question (${idx + 1})`}</li>
        </ul>
        <div className="nav-foot"><button type="button" className="icon-btn" aria-pressed={flags.has(q.id)} aria-label={flags.has(q.id) ? "Remove the flag" : "Flag this question"} onClick={toggleFlag}><Icon name="flag" size={19} /></button><b className="grow">{`${idx + 1} of ${p.items.length}`}</b>
          <button type="button" className="icon-btn boxed" disabled={idx === 0} aria-label="Previous question" onClick={() => go(idx - 1)}><Icon name="back" size={18} /></button><button type="button" className="icon-btn boxed" disabled={last} aria-label="Next question" onClick={() => skip()}><Icon name="chev" size={18} /></button></div>
        {isTutor && finishBtn}
      </aside>

      <div className="runner-main"><section className="q-card" aria-label={`Question ${idx + 1}`}>
        <div className="q-meta"><span className="q-chip">{`Q${idx + 1}`}</span>{place && <span className="q-place">{place.mod}<Icon name="chev" size={13} />{place.topic}</span>}<span className="mcq-id" title="Quote this ID when you report a problem">{q.publicId}</span>
          {!isMock && icon("bookmark", marks.has(q.id), marks.has(q.id) ? "Remove from Bookmarks" : "Bookmark this question", toggleMark)}
          {icon("flag", flags.has(q.id), flags.has(q.id) ? "Remove the flag" : "Flag this question", toggleFlag)}
          {!isMock && icon("alert", reporting, "Report a problem with this question", () => setReporting(!reporting))}</div>
        {reporting && (
          <form className="form report" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); sendReport(async () => { const r = await reportMcq(q.id, String(f.get("reason"))); setMsg(r.error ?? ""); if (r.ok) { setReporting(false); say(`We have your report on ${q.publicId}`); } }); }}>
            <label>{`What is wrong with ${q.publicId}?`}<textarea name="reason" required maxLength={1000} rows={3} /></label><SubmitButton className="btn-navy" busy="Sending…" waiting={reported}>Send report</SubmitButton></form>)}
        <p className="q-stem">{q.stem}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {q.imageUrl && <img className="q-img" src={q.imageUrl} alt="Figure for this question" loading="lazy" />}
        <div role="radiogroup" aria-label="Options" className="opts">
          {q.options.map((o) => {
            const k = rev?.key, isChosen = chosen === o.id;
            return (
              <div key={o.id} data-wait={(isTutor && !k && isChosen && saving === "saving") || undefined} className={`opt-box${k ? (o.id === k.correctId ? " correct" : isChosen ? " wrong" : " seen") : isChosen ? " chosen" : ""}`}>
                <button role="radio" aria-checked={isChosen} className="opt" disabled={isTutor && !!rev} onClick={() => choose(o.id)}
                  onKeyDown={(e) => { if (e.key >= "1" && e.key <= "5") { const t = q.options[Number(e.key) - 1]; if (t) choose(t.id); } }}>
                  <i className="dot" /><b>{`${o.label}.`}</b><span className="grow">{o.text}</span>
                  {k && o.id === k.correctId && <Icon name="check" size={20} />}{k && isChosen && o.id !== k.correctId && <Icon name="x" size={20} />}
                </button>
                {k && <p className="why">{isChosen && <b>Your answer. </b>}{k.explanations[o.id]}</p>}
              </div>);
          })}
        </div>
        {isTutor && !rev && saving === "saving" && answers[q.id]?.o && <p className="muted small" role="status">Checking your answer</p>}
        {rev && <p className={`verdict${rev.chosen === rev.key.correctId ? " ok" : ""}`} role="status"><Icon name={rev.chosen === rev.key.correctId ? "check" : "alert"} size={20} /><span><b>{`Correct answer: ${(() => { const o = q.options.find((x) => x.id === rev.key.correctId); return o ? `${o.label}. ${o.text}` : "marked above"; })()}`}</b>{rev.chosen === rev.key.correctId && " You chose it."}</span></p>}
        {isTutor && rev && rev.chosen !== rev.key.correctId && (
          p.aiLocked
            ? <a className="btn-ghost explain-btn" href="/plans"><Icon name="lock" size={16} />AI explanation is on paid plans</a>
            : <button className="btn-ghost explain-btn" onClick={() => {
                if (explained.has(q.id)) return openTutor();
                setExplained((x) => new Set(x).add(q.id));
                openTutor({ explain: { sessionId: p.sessionId, mcqId: q.id, publicId: q.publicId } });
              }}><Icon name="bot" size={16} />{explained.has(q.id) ? "Show the explanation in AI Tutor" : "Explain my mistake with AI"}</button>)}
        {isTutor && rev ? !!answers[q.id]?.c && <p className="conf">{`You said: ${CONFIDENCE[answers[q.id].c! - 1].toLowerCase()}. It is saved with your answer.`}</p> : (
          <div className="conf" role="group" aria-label="How sure are you?">
            <span><b>How sure are you?</b>{` ${isTutor ? "Optional. Pick this before your answer; you will see it next to your result." : "Optional. You will see it next to your result."}`}</span>
            <span className="chips">{CONFIDENCE.map((l, i) => <button key={l} type="button" aria-pressed={(conf ?? answers[q.id]?.c) === i + 1} className="chip" onClick={() => pickConfidence(i + 1)}>{l}</button>)}</span>
          </div>)}
        {msg && <p className="error" role="alert">{msg}</p>}
        {isTutor && !notesOpen && <button className="btn-ghost open-notes-m" onClick={openNotes}><Icon name="book" size={16} />Open notes</button>}
      </section>
      <div className="q-actions">
        <button className="btn-ghost" disabled={idx === 0} onClick={() => go(idx - 1)}><Icon name="back" size={17} />Previous</button>
        <span className="grow" />
        {!isTutor && <><button className="btn-ghost" disabled={last || !!answers[q.id]?.o} onClick={skip}>Skip<Icon name="skip" size={17} /></button>
          <SubmitButton type="button" className="btn submit" busy="Saving…" waiting={saving === "saving"} disabled={!answers[q.id]?.o} onClick={submit}><Icon name="check" size={18} />Submit answer</SubmitButton></>}
        <button className="btn-navy" disabled={last} onClick={skip}>Next<Icon name="arrow" size={17} /></button>
      </div></div>

      {isTutor && (
        <aside className="runner-notes" aria-label="Notes">
          {!notesOpen ? (
            <div className="notes-closed">
              <span className="mini big"><Icon name="book" size={26} /></span>
              <h2>{rev ? "Read about this" : "Notes"}</h2>
              <p>{rev ? place?.topic ?? "The notes of this topic" : "Opening them before you answer counts as help."}</p>
              <button className="btn-navy" onClick={openNotes}>Open notes</button></div>
          ) : (
            <div className="notes-open">
              <div className="note-tabs" role="tablist">{(["master", "revision"] as const).map((k) => <button key={k} role="tab" aria-selected={notesTab === k} onClick={() => setNotesTab(k)}><Icon name={k === "master" ? "book" : "file"} size={17} />{k === "master" ? "Master Notes" : "Revision Notes"}</button>)}<button type="button" className="icon-btn" aria-label="Close notes" onClick={() => { setNotesOpen(false); setView("q"); }}><Icon name="x" size={18} /></button></div>
              <iframe key={`${q.topicId}-${notesTab}`} title="Notes" src={`/read/topic/${q.topicId}?kind=${notesTab}&embed=1&mcq=${q.id}`} className="notes-frame" />
            </div>)}
        </aside>)}
      <div className="toast-area" role="status">{note && <span key={note.n} className={`toast${note.bad ? " bad" : ""}`}><Icon name={note.bad ? "alert" : "check"} size={16} />{note.text}</span>}</div>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { Ask } from "@/components/Ask";
import { SubmitButton } from "@/components/Form";
import { startTransition, useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { AnswerState, Key, QItem } from "@/lib/student/quiz";
import { answerTutor, finishSession, reportMcq, savePracticeAnswer, setMark, toggleBookmarkQuiet } from "@/lib/student/session-actions";
import { saveMockAnswer, submitMock } from "@/lib/student/mock-actions";
import { Icon } from "@/components/Icon";
import { McqOptions, McqPicture } from "@/components/McqOptions";
import { Rich } from "@/components/Rich";
import { openTutor } from "@/components/TutorPanel";
import { useLeaveGuard } from "./useLeaveGuard";

type Mode = "tutor" | "practice" | "mock";
type Revealed = Record<string, { key: Key; chosen: string }>;
export type RunnerProps = {
  sessionId: string; mode: Mode; area: "mock" | "qbank" | "quiz_builder"; items: QItem[]; initial: Record<string, AnswerState>; revealed: Revealed;
  bookmarked: string[]; flagged: string[]; preview?: boolean; startedAgoMs: number; remainingMs: number | null; aiLocked?: boolean; places: Record<string, { mod: string; topic: string }>;
};

const fmt = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? h + ":" : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`; };

const CONFIDENCE = ["Not sure", "Fairly sure", "Sure"];
const NOT_SAVED = "That was not saved. Check your connection and choose it again.";

const HOME = { mock: "/mocks", qbank: "/qbank", quiz_builder: "/quiz-builder" } as const;
const many = (n: number, one = "question") => `${n} ${n === 1 ? one : `${one}s`}`;

/** What really happens to the answers when this attempt is left now. */
function leaving(area: RunnerProps["area"], mode: Mode, answered: number, unsaved: boolean, preview?: boolean): string {
  const lost = unsaved ? " Your last answer was not saved." : "";
  if (preview) return "This is a preview: nothing you did here was saved.";
  if (area === "mock") return `Your answers are saved, but the time keeps running. You can come back from Mock Exams until it is over.${lost}`;
  if (area === "quiz_builder") return `Your answers are saved. You can continue from Quiz Builder, under My quizzes.${lost}`;
  if (!answered) return `You have not answered anything yet, so nothing is lost.${lost}`;
  return mode === "tutor" ? `The ${many(answered)} you answered ${answered === 1 ? "is" : "are"} saved in your progress. This session itself ends here: the next one starts from the first question.${lost}`
    : `Your ${answered === 1 ? "answer" : many(answered, "answer")} will be lost. Practice Mode is marked only when you press Finish session.`;
}

const secondsSince = (t: number) => Math.round((performance.now() - t) / 1000);

export function Runner(p: RunnerProps) {
  const router = useRouter();
  const [idx, setIdx] = useState(() => { const i = p.items.findIndex((q) => !p.initial[q.id]?.o); return i < 0 ? 0 : i; });
  const [answers, setAnswers] = useState(p.initial);
  const answersRef = useRef(p.initial); useEffect(() => { answersRef.current = answers; });
  const [revealed, setRevealed] = useState<Revealed>(p.revealed);
  const [marks, setMarks] = useState(new Set(p.bookmarked));
  const [flags, setFlags] = useState(new Set(p.flagged));
  const [skipped, setSkipped] = useState(() => { const end = p.items.findLastIndex((x) => p.initial[x.id]?.o); return new Set(p.items.slice(0, Math.max(0, end)).filter((x) => !p.initial[x.id]?.o).map((x) => x.id)); });
  const [conf, setConf] = useState<number | undefined>();
  const [view, setView] = useState<"q" | "p" | "n">("q");
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesTab, setNotesTab] = useState<"master" | "revision">("master");
  const [frames, setFrames] = useState<string[]>([]); // the notes opened so far, topic and kind: they stay as the student left them while the question changes
  const notesBox = useRef<HTMLDivElement>(null), [full, setFull] = useState(false);
  /** The notes over the whole screen. An iPhone has no full screen for a page: there they cover the window instead. */
  const fullNotes = (on: boolean) => { setFull(on); if (on) void notesBox.current?.requestFullscreen?.().catch(() => null); else if (document.fullscreenElement) void document.exitFullscreen(); };
  useEffect(() => {
    if (!notesOpen) return;
    // The panel ends where the screen ends, so its tabs, its zoom and its last line are all in view and nothing but the pages has to scroll.
    const fit = () => { const el = notesBox.current, r = el?.parentElement?.getBoundingClientRect(); if (el && r?.width && !el.dataset.full) el.style.setProperty("--notes-h", `${Math.max(340, Math.round(matchMedia("(max-width: 1000px)").matches ? innerHeight - r.top - scrollY - 8 : innerHeight - Math.max(76, r.top) - 14))}px`); };
    const back = () => { if (!document.fullscreenElement) { setFull(false); requestAnimationFrame(fit); } }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    const asked = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "cme:tutor") { setFull(false); if (document.fullscreenElement) void document.exitFullscreen(); } }; // Ask AI opens beside the notes, not behind them
    fit(); window.addEventListener("scroll", fit, { passive: true }); window.addEventListener("resize", fit); document.addEventListener("fullscreenchange", back); window.addEventListener("keydown", key); window.addEventListener("message", asked);
    return () => { window.removeEventListener("scroll", fit); window.removeEventListener("resize", fit); document.removeEventListener("fullscreenchange", back); window.removeEventListener("keydown", key); window.removeEventListener("message", asked); };
  }, [notesOpen, view, full]);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean; n: number } | null>(null); // short feedback for save actions
  const [reporting, setReporting] = useState(false);
  const [explained, setExplained] = useState<Set<string>>(new Set()); // asked once: the answer is in the AI Tutor panel
  const [pending, start] = useTransition();
  const t0 = useRef(0), qStart = useRef(0);
  const [now, setNow] = useState(0);
  const q = p.items[idx], notes = `${q?.topicId}?kind=${notesTab}`;
  if (notesOpen && !frames.includes(notes)) setFrames([...frames, notes].slice(-5)); // a quiz over many topics keeps the last five
  const isMock = p.mode === "mock", isTutor = p.mode === "tutor";

  useEffect(() => { t0.current = performance.now(); const t = setInterval(() => setNow(performance.now() - t0.current), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { qStart.current = performance.now(); }, [idx]);
  const kept = `cme:skipped:${p.sessionId}`; // a reload shows the same skipped questions; answers live on the server
  useEffect(() => { const was = sessionStorage.getItem(kept); if (was) startTransition(() => setSkipped((x) => new Set([...x, ...was.split(",")]))); }, [kept]);
  useEffect(() => { if (skipped.size) sessionStorage.setItem(kept, [...skipped].join(",")); }, [kept, skipped]);
  const go = (i: number) => { setIdx(i); setConf(undefined); setReporting(false); setMsg(""); };
  /** Moving on without an answer is a skip, with Next or with a later number of the navigator. Going back is not. */
  const move = (i: number) => { if (i > idx && !answers[q.id]?.o) setSkipped((x) => new Set(x).add(q.id)); go(i); };
  const remaining = p.remainingMs !== null ? p.remainingMs - now : null;
  const submitting = useRef(false), guard = useLeaveGuard(submitting, HOME[p.area]), [ending, setEnding] = useState(false), [handIn, setHandIn] = useState(false), [reported, sendReport] = useTransition();
  const finish = useCallback(() => { if (submitting.current) return; submitting.current = true; setEnding(true);
    if (p.preview) { router.push(`/preview/result?mode=${p.mode}&q=${p.items.map((i) => i.id).join(",")}&a=${p.items.flatMap((i) => (answersRef.current[i.id]?.o ? [`${i.id}.${answersRef.current[i.id].o}`] : [])).join(",")}`); return; } // the result page only reads
    start(() => { (isMock ? submitMock(p.sessionId) : finishSession(p.sessionId)); }); }, [isMock, p.sessionId, p.preview, p.mode, p.items, router]);
  useEffect(() => { if (isMock && remaining !== null && remaining <= 0) finish(); }, [isMock, remaining, finish]);

  const say = (text: string, bad?: boolean) => setNote((x) => ({ text, bad, n: (x?.n ?? 0) + 1 }));
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), note.bad ? 6000 : 2600); return () => clearTimeout(t); }, [note]);

  const seconds = () => secondsSince(qStart.current);
  /** Before answering: kept with the coming answer. After answering (Practice/Mock): saved at once with the answer already given. */
  const pickConfidence = (v: number) => {
    setConf(v);
    const o = answers[q.id]?.o; if (!o || isTutor) return;
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], c: v } }));
    if (p.preview) return;
    start(async () => {
      const r = isMock ? await saveMockAnswer(p.sessionId, q.id, o, null, { seconds: 0, confidence: v }) : await savePracticeAnswer(p.sessionId, q.id, o, { seconds: 0, confidence: v });
      say(r.ok ? `Saved: ${CONFIDENCE[v - 1].toLowerCase()}` : NOT_SAVED, !r.ok);
    });
  };
  const choose = (optionId: string) => {
    if (isTutor && answers[q.id]?.o) return; // one answer in Tutor Mode, also when an option is pressed twice
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], o: optionId, c: conf ?? a[q.id]?.c } }));
    setSaving("saving");
    start(async () => {
      if (p.preview) { // the key is only read, from a route that refuses everyone but a previewing superadmin; nothing is stored
        if (!isTutor) { setSaving("saved"); return; }
        const r = await fetch(`/preview/data?op=key&mcq=${q.id}`).then((x) => (x.ok ? x.json() : null), () => null) as Record<string, Key> | null;
        if (!r?.[q.id]) { setSaving("error"); setMsg("Could not check the answer."); setAnswers((a) => { const c = { ...a }; delete c[q.id]; return c; }); return; }
        setRevealed((x) => ({ ...x, [q.id]: { key: r[q.id], chosen: optionId } })); setSaving("saved"); return;
      }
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
    if (!p.preview) start(async () => { if (isMock) await saveMockAnswer(p.sessionId, q.id, null, on); else await setMark(p.sessionId, q.id, "flag", on); });
  };
  const toggleMark = () => p.preview ? setMarks((m) => { const n = new Set(m); if (!n.delete(q.id)) n.add(q.id); return n; }) : start(async () => { const r = await toggleBookmarkQuiet(q.id); setMarks((m) => { const n = new Set(m); r.on ? n.add(q.id) : n.delete(q.id); return n; }); say(r.error ?? (r.on ? "Saved to Bookmarks" : "Removed from Bookmarks"), !!r.error); });
  const openNotes = () => {
    setNotesOpen(true); setView("n");
    if (!p.preview && !revealed[q.id] && !answers[q.id]?.o) { setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], a: 1 } })); start(async () => { await setMark(p.sessionId, q.id, "assisted", true); }); }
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
  const end = () => setHandIn(true);
  const blank = p.items.length - answeredCount, skips = p.items.filter((i) => !answers[i.id]?.o && (skipped.has(i.id) || i.id === q.id)).length; // the open question counts: handing in is moving on
  const reminder = !blank ? "Every question has an answer." : `${skips ? `You skipped ${many(skips)}.` : ""}${blank > skips ? ` ${skips ? `${blank - skips} more` : many(blank)} ${blank - skips === 1 ? "has" : "have"} no answer yet.` : ""} ${isTutor ? "You can still go back and answer." : `${blank === 1 ? "It counts" : "They count"} as not answered.`}`.trim();
  /** Practice and Mock keep the choice the moment it is made; this moves on to the next question without an answer. */
  const submit = () => { const n = p.items.length, next = Array.from({ length: n - 1 }, (_, i) => (idx + 1 + i) % n).find((i) => !answers[p.items[i].id]?.o); if (next === undefined) end(); else go(next); };
  const clock = <span className={`clock${isMock && remaining !== null && remaining < 60000 ? " low" : ""}`} aria-live="off"><Icon name="timer" size={22} /><span><small>{isMock ? "Time remaining" : "Time used"}</small><b>{fmt(isMock && remaining !== null ? remaining : p.startedAgoMs + now)}</b></span></span>;
  const finishBtn = <SubmitButton type="button" className="finish" busy={isMock ? "Submitting…" : "Finishing…"} waiting={ending} onClick={end}><Icon name="flag" size={18} />{isMock ? "Submit exam" : "Finish session"}</SubmitButton>;
  const icon = (name: "bookmark" | "flag", on: boolean, label: string, act: () => void) => <button type="button" className="icon-btn" aria-pressed={on} aria-label={label} title={label} onClick={act}><Icon name={name} size={20} /></button>;

  return (
    <div className="runner" data-mode={p.mode} data-view={view} data-notes={notesOpen ? "1" : "0"}>
      {!isTutor && <div className="run-strip">
        {isMock && <span className="run-mode"><Icon name="checkfile" size={20} />Mock exam</span>}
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
        <div className="nav-head"><h2>Questions</h2>{isTutor && clock}</div>
        {isTutor && <div className="nav-prog"><div className="bar"><i style={{ width: `${(answeredCount / p.items.length) * 100}%` }} /></div><small>{`${answeredCount} of ${p.items.length}`}</small></div>}
        <div className="palette-grid">{p.items.map((it, i) => { const s = status(it.id), f = flags.has(it.id), b = marks.has(it.id); return (
          <button key={it.id} className={`pal ${s}${i === idx ? " current" : ""}`} onClick={() => { move(i); setView("q"); }} aria-label={`Question ${i + 1}, ${STATE[s][0].toLowerCase()}${f ? ", flagged" : ""}${b ? ", bookmarked" : ""}`} aria-current={i === idx}>
            {i + 1}{STATE[s][1] && <Icon name={STATE[s][1]!} size={12} />}{f && <i className="corner f"><Icon name="flag" size={11} /></i>}{b && <i className="corner b"><Icon name="bookmark" size={11} /></i>}</button>); })}</div>
        <ul className="legend">
          {(isTutor ? ["correct", "wrong", "skipped", "todo"] as const : ["answered", "skipped", "todo"] as const).map((s) => <li key={s}><i className={`pal ${s}`}>{STATE[s][1] && <Icon name={STATE[s][1]!} size={12} />}</i>{`${STATE[s][0]} (${tally(s)})`}</li>)}
        </ul>
        {isTutor && finishBtn}
      </aside>

      <div className="runner-main"><section className="q-card" aria-label={`Question ${idx + 1}`}>
        <div className="q-meta"><span className="q-chip">{`Q${idx + 1}`}</span>{place && <span className="q-place">{place.mod}<Icon name="chev" size={13} />{place.topic}</span>}<span className="mcq-id" title="Quote this ID when you report a problem">{q.publicId}</span>
          {!isMock && icon("bookmark", marks.has(q.id), marks.has(q.id) ? "Remove from Bookmarks" : "Bookmark this question", toggleMark)}
          {icon("flag", flags.has(q.id), flags.has(q.id) ? "Remove the flag" : "Flag this question", toggleFlag)}
          {!isMock && <button type="button" className="link-btn report-btn" aria-expanded={reporting} onClick={() => setReporting(!reporting)}><Icon name="alert" size={17} />Report a problem</button>}</div>
        {reporting && (
          <form className="form report" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); sendReport(async () => { const r = await reportMcq(q.id, String(f.get("reason"))); setMsg(r.error ?? ""); if (r.ok) { setReporting(false); say(`We have your report on ${q.publicId}`); } }); }}>
            <label>{`What is wrong with ${q.publicId}?`}<textarea name="reason" required maxLength={1000} rows={3} /></label><SubmitButton className="btn" busy="Sending…" waiting={reported}>Send report</SubmitButton></form>)}
        {q.rich ? <Rich className="q-stem" blocks={q.rich} /> : <p className="q-stem">{q.stem}</p>}
        {q.image && <McqPicture className="q-img" pic={q.image} alt="Figure for this question" />}
        <McqOptions key={q.id} options={q.options} chosen={chosen} answer={rev?.key} waiting={isTutor && saving === "saving"} onChoose={choose} />
        {isTutor && !rev && saving === "saving" && answers[q.id]?.o && <p className="muted small" role="status">Checking your answer</p>}
        {rev && <p className="sr-only" role="status">{`${rev.chosen === rev.key.correctId ? "Correct." : "Wrong."} The correct answer is ${q.options.find((x) => x.id === rev.key.correctId)?.label ?? "marked"}.`}</p>}
        {isTutor && rev && rev.chosen !== rev.key.correctId && (
          p.preview ? null : p.aiLocked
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
        {!isTutor && <SubmitButton type="button" className="btn submit" busy="Saving…" waiting={saving === "saving"} disabled={!answers[q.id]?.o} onClick={submit}><Icon name="check" size={18} />Submit answer</SubmitButton>}
        <button className={isTutor ? "btn" : "btn-ghost"} disabled={last} onClick={() => move(idx + 1)}>Next<Icon name="arrow" size={17} /></button>
      </div></div>

      {isTutor && (
        <aside className="runner-notes" aria-label="Notes">
          {!notesOpen && (
            <div className="notes-closed">
              <span className="mini big"><Icon name="book" size={26} /></span>
              <h2>{rev ? "Read about this" : "Notes"}</h2>
              <p>{rev ? place?.topic ?? "The notes of this topic" : "Opening them before you answer counts as help."}</p>
              <button className="btn-ghost" onClick={openNotes}>Open notes</button></div>)}
          {frames.length > 0 && (
            <div className={notesOpen ? "notes-open" : "notes-off"} ref={notesBox} data-full={full || undefined}>
              <div className="note-tabs" role="tablist">{(["master", "revision"] as const).map((k) => <button key={k} role="tab" aria-selected={notesTab === k} onClick={() => setNotesTab(k)}><Icon name={k === "master" ? "book" : "file"} size={17} />{k === "master" ? "Master Notes" : "Revision Notes"}</button>)}<button type="button" className="icon-btn" aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"} onClick={() => fullNotes(!full)}><Icon name={full ? "shrink" : "expand"} size={18} /></button><button type="button" className="icon-btn" aria-label="Close notes" onClick={() => { fullNotes(false); setNotesOpen(false); setView("q"); }}><Icon name="x" size={18} /></button></div>
              <div className="notes-frames">{frames.map((x) => <iframe key={x} title="Notes" src={`/read/topic/${x}&embed=1`} className={x === notes ? "notes-frame" : "notes-kept"} onLoad={(e) => e.currentTarget.setAttribute("data-ready", "")} />)}</div>
              <p className="notes-wait" role="status"><i className="spin" />Opening the notes…</p>
            </div>)}
        </aside>)}
      {guard.asking && <Ask title="Are you sure you want to leave?" no="Stay" yes="Leave" danger onNo={guard.stay} onYes={guard.leave}>{leaving(p.area, p.mode, answeredCount, saving === "error", p.preview)}</Ask>}
      {handIn && !guard.asking && <Ask title={isMock ? "Submit the exam?" : "Finish this session?"} no="Go back" yes={isMock ? "Submit exam" : "Finish session"} onNo={() => setHandIn(false)} onYes={() => { setHandIn(false); finish(); }}>{reminder}</Ask>}
      <div className="toast-area" role="status">{note && <span key={note.n} className={`toast${note.bad ? " bad" : ""}`}><Icon name={note.bad ? "alert" : "check"} size={16} />{note.text}</span>}</div>
    </div>
  );
}

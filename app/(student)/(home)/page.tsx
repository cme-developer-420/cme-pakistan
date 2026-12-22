import Link from "next/link";
import { ExampleQuestion } from "@/components/ExampleQuestion";
import { Icon } from "@/components/Icon";
import { ModuleCards } from "@/components/ModuleCards";
import { PlateFigure } from "@/components/Plate";
import { SubjectList } from "@/components/SubjectList";
import { Bar } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { countLine, getCatalog, getOpenTopics, placeOf, plural } from "@/lib/student/catalog";
import { WEAK_BELOW_PCT, WEAK_MIN_QUESTIONS, attemptStats, getProgressRows, getStreak, topicState, trackerTree } from "@/lib/student/progress";
import { pktDate, pktDay } from "@/lib/time";

const WK = ["S", "M", "T", "W", "T", "F", "S"];
type Attempt = { topic_id: string; is_correct: boolean; created_at: string };

export default async function Dashboard() {
  const viewer = await requireViewer();
  const sb = await createClient();
  const [cat, rows, streak, recentRes, open] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(),
    sb.from("attempts").select("topic_id,is_correct,created_at").order("created_at", { ascending: false }).limit(150),
    getOpenTopics(),
  ]);
  const recent = ((recentRes.data ?? []) as Attempt[]).filter((a) => placeOf(cat, a.topic_id));
  const tree = trackerTree(cat, rows), stats = attemptStats(rows), today = pktDate();
  // What next: the topic last worked on until it is done, then the first one not done that this plan can open.
  const ordered = cat.blocks.flatMap((b) => cat.modules.filter((m) => m.block_id === b.id).flatMap((m) => cat.subjects.filter((s) => s.module_id === m.id).flatMap((s) => cat.topics.filter((t) => t.subject_id === s.id))));
  const last = recent[0]?.topic_id;
  const todo = ordered.find((t) => countLine(cat.countOf(t.id)) && (!open || open.has(t.id)) && topicState(cat, rows, t.id) !== "done");
  const next = placeOf(cat, last && topicState(cat, rows, last) !== "done" ? last : todo?.id ?? last ?? null);
  const firstBlock = cat.blocks[0], first = cat.modules.find((m) => m.block_id === firstBlock?.id);
  const mod = next?.mod ?? first;
  const counts = next && cat.countOf(next.topic.id), tried = next ? rows.get(next.topic.id)?.mcqs_attempted ?? 0 : 0;
  const resumed = !!next && topicState(cat, rows, next.topic.id) !== "not_started";
  const started = streak.best > 0 || rows.size > 0;

  // Recent work: one line per topic and day.
  const groups = new Map<string, { id: string; at: string; n: number; right: number }>();
  for (const a of recent) {
    const k = `${a.topic_id} ${pktDay(a.created_at)}`, g = groups.get(k) ?? { id: a.topic_id, at: a.created_at, n: 0, right: 0 };
    g.n++; if (a.is_correct) g.right++; groups.set(k, g);
  }
  const activity = [...groups.values()].slice(0, 5);
  const weak = stats.weak[0], weakPlace = weak && placeOf(cat, weak.topicId);
  const paid = viewer.plan !== "free";
  const quick = [
    { href: "/qbank", icon: "list", t: "MCQ Bank", d: "Tutor or Practice mode, by subject" },
    { href: "/notes", icon: "book", t: "Notes", d: "Lecture, textbook and revision" },
    { href: "/quiz-builder", icon: "sliders", t: "Quiz Builder", d: "Mix topics into one quiz" },
    { href: "/mocks", icon: "timer", t: "Mock Exams", d: "Timed, marked at once" },
    stats.wrong > 0 && paid ? { href: "/qbank/review", icon: "flag", t: "Questions I got wrong", d: "Go over them again" } : { href: "/bookmarks", icon: "bookmark", t: "Bookmarks", d: "What you saved for later" },
  ] as const;

  return (
    <>
      <h1 className="page-title">Assalam-o-Alaikum, {viewer.name.split(" ")[0]}</h1>
      <div className="dash">
        {mod && (
          <section className="hero" aria-label={resumed ? "Continue studying" : "Start here"}>
            <PlateFigure of={mod.title} />
            {next && counts ? (<>
              <small>{resumed ? "Continue with" : "Start with"}</small>
              <h2>{next.topic.title}</h2>
              <p>{next.block.title}, {next.mod.title}, {next.subject.title}{countLine(counts) && <><br />{countLine(counts)}</>}</p>
              <div className="actions"><Link href={`/topic/${next.topic.id}`} className="btn">{resumed ? "Resume topic" : "Open topic"}</Link></div>
              {tried > 0 && counts.mcqs > 0 && <div className="hero-progress"><Bar pct={Math.min(100, Math.round((tried / counts.mcqs) * 100))} /><small>{tried} of {plural(counts.mcqs, "MCQ")} tried</small></div>}
            </>) : (<>
              <small>{firstBlock.title}</small>
              <h2>Start with {mod.title}</h2>
              <p>Its subjects are split into short topics, with the notes and the MCQs side by side.</p>
              <div className="actions"><Link href={`/browse/${firstBlock.id}?module=${mod.id}`} className="btn">Open {mod.title}</Link></div>
            </>)}
          </section>)}

        <section className="gauges" aria-label="Your progress">
          <div>
            <div className="gauge-row"><span>Study streak</span>{streak.current > 0 && <b>{plural(streak.current, "day")}</b>}</div>
            <div className="week">
              {streak.week.map((d) => (
                <span key={d.day} className={`day${d.active ? " on" : ""}${d.day === today ? " today" : ""}`} title={d.day}>
                  <i>{d.active ? <Icon name="check" size={13} /> : null}</i>{WK[new Date(d.day + "T00:00:00Z").getUTCDay()]}
                </span>))}
            </div>
            <p>{streak.activeToday ? `Today is counted.${streak.best > streak.current ? ` Your best is ${plural(streak.best, "day")}.` : ""}` : "One MCQ or one note counts today."}</p>
          </div>
          <div>
            <div className="gauge-row"><span>Accuracy</span>{stats.attempts > 0 && <b>{stats.accuracy}%</b>}</div>
            <p>{stats.attempts > 0 ? `${stats.correct} right of ${plural(stats.attempts, "answer")}` : "Measured from your first answer."}</p>
          </div>
          <div>
            <div className="gauge-row"><span>Syllabus completed</span>{tree.total.done > 0 && <b>{tree.total.pct}%</b>}</div>
            {tree.total.done > 0 && <p>{tree.total.done} of {plural(tree.total.total, "topic")}</p>}
            <div className="blocks-bar">
              {tree.blocks.map((b) => <div key={b.id}><span>{b.title}</span><Bar pct={b.pct} /><small>{b.total ? `${b.done}/${b.total}` : plural(b.modules.length, "module")}</small></div>)}
            </div>
          </div>
        </section>
      </div>

      <div className="two">
        <div>
          {!started || stats.attempts === 0 ? <><h2>See how a question is explained</h2><ExampleQuestion /></> : (<>
            <h2>What to revise</h2>
            {!paid ? <p className="unlock-bar"><span>Weak topics are worked out for you on the paid plans.</span><Link className="link" href="/plans">Compare plans</Link></p>
              : weak && weakPlace ? (
                <div className="focus">
                  <small>{weakPlace.subject.title}, {weakPlace.mod.title}</small>
                  <h3>{weakPlace.topic.title}</h3>
                  <p>{weak.right} of {weak.total} answers right. Read the notes once, then try the questions again.</p>
                  <div className="actions" style={{ margin: 0 }}><Link className="btn-link ghost" href={`/topic/${weak.topicId}`}>Open the notes</Link><Link className="btn-link ghost" href={`/qbank/start?topic=${weak.topicId}&mode=practice`}>Practise again</Link></div>
                </div>)
              : <p className="muted" style={{ marginTop: 0 }}>Nothing is weak so far. A topic is listed here after {WEAK_MIN_QUESTIONS} questions if under {WEAK_BELOW_PCT}% are right.</p>}
            <section className="contents" aria-label="Recent activity" style={{ marginTop: 32 }}>
              <h3>Recent activity</h3>
              {activity.map((g) => { const p = placeOf(cat, g.id)!; return (
                <Link key={g.id + g.at} href={`/topic/${g.id}`} className="contents-row">
                  <span className="grow"><b>{p.topic.title}</b><small>{p.subject.title}, {pktDay(g.at) === pktDay(new Date().toISOString()) ? "today" : pktDay(g.at)}</small></span>
                  <span className="muted small">{g.right} of {g.n} right</span><Icon name="chev" size={17} />
                </Link>); })}
            </section>
          </>)}
        </div>
        <div>
          <h2>Go to</h2>
          <ul className="quick">{quick.map((q) => <li key={q.href}><Link href={q.href}><Icon name={q.icon} size={20} /><span>{q.t}<small>{q.d}</small></span><Icon name="chev" size={16} /></Link></li>)}</ul>
        </div>
      </div>

      {next && mod && <><div className="sec-head"><h2>Subjects in {mod.title}</h2></div><SubjectList cat={cat} rows={rows} moduleId={mod.id} open={open} /></>}
      <div className="sec-head"><h2>Your year</h2><Link href="/browse">Whole curriculum</Link></div>
      <ModuleCards cat={cat} tree={tree} />
    </>
  );
}

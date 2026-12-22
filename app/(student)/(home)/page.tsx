import Link from "next/link";
import { Icon } from "@/components/Icon";
import { SubjectList } from "@/components/SubjectList";
import { Bar } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { countLine, getCatalog, placeOf, plural } from "@/lib/student/catalog";
import { getProgressRows, getStreak, topicState, trackerTree } from "@/lib/student/progress";
import { pktDate } from "@/lib/time";

const WK = ["S", "M", "T", "W", "T", "F", "S"];

export default async function Dashboard() {
  const viewer = await requireViewer();
  const sb = await createClient();
  const [cat, rows, streak, last, firstOpen] = await Promise.all([
    getCatalog(), getProgressRows(), getStreak(),
    sb.from("attempts").select("topic_id").order("created_at", { ascending: false }).limit(1),
    viewer.plan === "free" ? sb.from("mcqs").select("topic_id").limit(1) : Promise.resolve({ data: null }), // RLS: free sees only preview MCQs
  ]);
  // The next step: the topic last worked on, else the first one this student can really open.
  const ordered = cat.blocks.flatMap((b) => cat.modules.filter((m) => m.block_id === b.id).flatMap((m) => cat.subjects.filter((s) => s.module_id === m.id).flatMap((s) => cat.topics.filter((t) => t.subject_id === s.id))));
  const next = placeOf(cat, last.data?.[0]?.topic_id ?? null) ?? placeOf(cat, firstOpen.data?.[0]?.topic_id ?? null)
    ?? placeOf(cat, ordered.find((t) => countLine(cat.countOf(t.id)))?.id ?? null);
  const greeting = <h1 className="page-title">Assalam-o-Alaikum, {viewer.name.split(" ")[0]}</h1>;

  // Nothing published yet: say so once, and show how the year is laid out.
  if (!next) return (
    <>
      {greeting}
      <section className="hero" style={{ marginTop: 20 }} aria-label="Start here">
        <h2>Your first topics are being prepared</h2>
        <p>Notes and MCQs appear here as soon as the CME team publishes them. Until then, see how your year is laid out.</p>
        <Link href="/browse" className="btn">See the curriculum</Link>
      </section>
      <div className="contents" style={{ marginTop: 24 }}>
        <h3>1st Year MBBS</h3>
        {cat.blocks.map((b) => (
          <Link key={b.id} href={`/browse/${b.id}`} className="contents-row">
            <span className="grow"><b>{b.title}</b><small>{cat.modules.filter((m) => m.block_id === b.id).map((m) => m.title).join(", ")}</small></span><Icon name="chev" size={17} />
          </Link>))}
      </div>
    </>
  );

  const { topic, subject, mod, block } = next;
  const counts = cat.countOf(topic.id), tried = rows.get(topic.id)?.mcqs_attempted ?? 0;
  const resumed = tried > 0 || topicState(cat, rows, topic.id) !== "not_started";
  const tree = trackerTree(cat, rows);
  const today = pktDate();
  const started = streak.best > 0 || rows.size > 0;
  return (
    <>
      {greeting}
      <div className={started ? "grid-dash" : undefined} style={{ marginTop: 20 }}>
        <section className="hero" aria-label={resumed ? "Continue studying" : "Start here"}>
          <div className="hero-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <small>{resumed ? "Continue with" : "Start with"}</small>
              <h2>{topic.title}</h2>
              <p>{block.title}, {mod.title}, {subject.title}{countLine(counts) && <><br />{countLine(counts)}</>}</p>
              <Link href={`/topic/${topic.id}`} className="btn">{resumed ? "Resume topic" : "Open topic"}</Link>
              {tried > 0 && counts.mcqs > 0 && (
                <div className="hero-progress"><Bar pct={Math.min(100, Math.round((tried / counts.mcqs) * 100))} /><small>{tried} of {plural(counts.mcqs, "MCQ")} tried</small></div>)}
            </div>
            {tree.total.done > 0 && (
              <div style={{ display: "grid", justifyItems: "center", gap: 10 }}>
                <div className="ring" style={{ ["--p" as string]: `${tree.total.pct}%` }} role="img" aria-label={`Syllabus ${tree.total.pct}% done`}><div><strong>{tree.total.pct}%</strong></div></div>
                <small>{tree.total.done} of {plural(tree.total.total, "topic")} done</small>
              </div>)}
          </div>
        </section>

        {started && (
          <section className="card" aria-label="Study streak">
            <h2>{streak.current > 0 ? `${streak.current}-day streak` : "Start a new streak today"}</h2>
            <div className="week">
              {streak.week.map((d) => (
                <span key={d.day} className={`day${d.active ? " on" : ""}${d.day === today ? " today" : ""}`} title={d.day}>
                  <i>{d.active ? <Icon name="check" size={15} /> : null}</i>{d.day === today ? "Today" : WK[new Date(d.day + "T00:00:00Z").getUTCDay()]}
                </span>))}
            </div>
            <p className="muted small" style={{ margin: 0 }}>{streak.activeToday ? "Today is counted." : "Answer one MCQ or open one note to count today."}{streak.best > streak.current && ` Your best is ${plural(streak.best, "day")}.`}</p>
            <Link href="/analytics" className="link" style={{ display: "inline-block", marginTop: 16 }}>Syllabus tracker</Link>
          </section>)}
      </div>

      <div className="sec-head"><h2>Subjects in {mod.title}</h2><Link href="/browse">All blocks</Link></div>
      <SubjectList cat={cat} rows={rows} moduleId={mod.id} />
    </>
  );
}

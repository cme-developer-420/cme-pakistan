import Link from "next/link";
import { Icon } from "@/components/Icon";
import { TutorChat } from "@/components/TutorChat";
import { requireViewer } from "@/lib/auth/session";
import { PLAN_CONFIG } from "@/lib/plans";

export const dynamic = "force-dynamic";

/** AI Tutor. Free = fully locked, zero use (no sample). Highlight Ask AI arrives here with ?ask=&from=. */
export default async function Tutor({ searchParams }: { searchParams: Promise<{ ask?: string; from?: string; topic?: string }> }) {
  const viewer = await requireViewer();
  const sp = await searchParams;
  if (viewer.plan === "free") {
    return (
      <>
        <h1 className="page-title">AI Tutor</h1>
        <p className="lede">Ask questions and get answers only from CME notes, with the source shown.</p>
        <section className="card lock-card" style={{ maxWidth: 640 }}>
          <span className="ill"><Icon name="lock" size={26} /></span>
          <h2>The AI tutor is part of the paid plans</h2>
          <p className="muted">It answers only from CME lecture and textbook notes, shows where each answer comes from, and says clearly when something is not in the material. Highlight Ask AI and &ldquo;explain my wrong answer&rdquo; use the same limit.</p>
          <ul className="list" style={{ margin: "12px 0 18px" }}>
            <li><b>Monthly</b> — {PLAN_CONFIG.monthly.aiDaily} questions a day, {PLAN_CONFIG.monthly.aiMonthly} a month</li>
            <li><b>Yearly</b> — {PLAN_CONFIG.yearly.aiDaily} questions a day, {PLAN_CONFIG.yearly.aiMonthly} a month</li>
          </ul>
          <Link className="btn-link" href="/plans">See plans</Link>
        </section>
      </>
    );
  }
  const from = typeof sp.from === "string" && /^(note|chapter):[0-9a-f:-]{36,80}$/.test(sp.from) ? sp.from : null;
  const text = typeof sp.ask === "string" ? sp.ask.slice(0, 1500) : "";
  const topic = typeof sp.topic === "string" && /^[0-9a-f-]{36}$/.test(sp.topic) ? sp.topic : null;
  return (
    <>
      <h1 className="page-title">AI Tutor</h1>
      <p className="lede">Answers only from CME material, with the source shown. Ask in English, Roman Urdu or Urdu — the answer comes back in the same language.</p>
      <div className="tutor-page"><TutorChat key={`${from}|${text}`} highlight={from && text ? { from, text } : null} topicId={topic} /></div>
    </>
  );
}

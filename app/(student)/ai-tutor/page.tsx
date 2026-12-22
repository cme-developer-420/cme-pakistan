import Link from "next/link";
import { redirect } from "next/navigation";
import { ExampleAnswers } from "@/components/Examples";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";

const POINTS = [
  ["It answers from CME notes only", "Every answer names the notes it came from. If the notes do not cover it, it says so."],
  ["It works where you are reading", "Select a line in the notes and ask for a simpler version, an example or the exam points."],
  ["It explains your mistakes", "After a wrong answer in Tutor mode, it goes through why your option was not the right one."],
  ["It answers in your language", "Write in English, Roman Urdu or Urdu. Medical terms stay in English."],
] as const;

/** Free sees what the AI Tutor does (recorded example, no AI call). Paid plans have the panel itself on every page. */
export default async function AiTutorPreview() {
  if ((await requireViewer()).plan !== "free") redirect("/");
  return (
    <>
      <h1>AI Tutor</h1>
      <p className="lede">Ask about anything in your notes and get a short answer with its source.</p>
      <section className="unlock-bar unlock"><p><Icon name="lock" size={18} />The AI Tutor is part of the paid plans.</p><Link className="btn-link" href="/plans">See plans</Link></section>
      <ExampleAnswers />
      <ul className="rule-list">{POINTS.map(([t, d]) => <li key={t}><b>{t}</b><small>{d}</small></li>)}</ul>
    </>
  );
}

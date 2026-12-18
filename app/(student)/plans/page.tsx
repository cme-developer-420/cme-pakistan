import Link from "next/link";
import { requireViewer } from "@/lib/auth/session";
import { PLAN_CONFIG } from "@/lib/plans";

const ROWS: { label: string; free: string; paid: (p: "monthly" | "yearly") => string }[] = [
  { label: "MCQs", free: "Fixed preview of 10", paid: () => "Full bank with explanations for every option" },
  { label: "Notes", free: "Fixed preview of 2", paid: () => "All lecture, textbook and revision notes" },
  { label: "Mock exams and Quiz Builder", free: "Visible, locked", paid: () => "Included" },
  { label: "AI tutor and Highlight Ask AI", free: "Locked", paid: (p) => `${PLAN_CONFIG[p].aiDaily} questions a day, ${PLAN_CONFIG[p].aiMonthly} a month` },
  { label: "Syllabus tracker and progress", free: "Basic", paid: () => "Full" },
  { label: "Study streak and Talk to a real person", free: "Yes", paid: () => "Yes" },
];

export default async function Plans() {
  const v = await requireViewer();
  const card = (k: "free" | "monthly" | "yearly") => (
    <section key={k} className="card" aria-label={`${PLAN_CONFIG[k].label} plan`}>
      <h2 style={{ fontSize: 22 }}>{PLAN_CONFIG[k].label}{v.plan === k && <span className="badge" style={{ marginLeft: 8 }}>Your plan</span>}</h2>
      <p className="plan-price">{k === "free" ? "Rs 0" : `Rs ${PLAN_CONFIG[k].pricePkr.toLocaleString("en-US")}`}<small className="muted" style={{ fontSize: 15, fontWeight: 500 }}>{k === "monthly" ? " / month" : k === "yearly" ? " / year" : ""}</small></p>
      <ul className="list">{ROWS.map((r) => <li key={r.label}><b>{r.label}:</b> {k === "free" ? r.free : r.paid(k)}</li>)}</ul>
      {k !== "free" && v.plan !== k && <p style={{ marginTop: 14 }}><Link className="btn-link" href={`/plans/pay?plan=${k}`}>Choose {PLAN_CONFIG[k].label}</Link></p>}
    </section>
  );
  return (<><h1>Plans</h1><p className="muted">Pay by bank transfer or Easypaisa, upload the screenshot and your transaction ID, and the team activates your plan.</p><div className="plans" style={{ marginTop: 16 }}>{card("free")}{card("monthly")}{card("yearly")}</div></>);
}

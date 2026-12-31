import { pktDayTime } from "@/lib/time";
import Link from "@/components/Link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanupNow } from "../actions";
import { connectionStatus, connLabel, type Conn } from "@/lib/admin/status";

const cls = (c: Conn) => (c === "connected" ? "status-ok" : c === "error" ? "status-err" : "status-off");
const dot = (c: Conn) => (c === "connected" ? "ok" : c === "error" ? "err" : "off");

export default async function AdminHome() {
  const viewer = await requireAdmin();
  if (viewer.role === "student_review") redirect("/admin/review");
  const db = createAdminClient(), boss = viewer.role === "superadmin", mine = (roles: string[]) => roles.includes(viewer.role);
  const head = (t: string) => db.from(t).select("id", { count: "exact", head: true });
  const [pay, m, n, k, ed, cards, rep, said, failed, cleanup, conn] = await Promise.all([
    head("payments").eq("status", "pending"),
    head("mcqs").eq("status", "waiting_for_checking"), head("notes").eq("status", "waiting_for_checking"),
    head("mock_exams").eq("status", "waiting_for_checking"),
    head("content_edits").eq("status", "waiting_for_checking"), head("flashcards").eq("status", "waiting_for_checking"),
    head("content_reports").eq("status", "open"),
    head("review_reports").eq("status", "open"),
    head("notes").eq("text_status", "failed").neq("status", "removed"),
    boss ? db.from("ops_log").select("kind, created_at").eq("ok", false).eq("kind", "cleanup").order("created_at", { ascending: false }).limit(3) : { data: [] },
    boss ? connectionStatus() : null,
  ]);
  const review = (m.count ?? 0) + (n.count ?? 0) + (k.count ?? 0) + (ed.count ?? 0) + (cards.count ?? 0);

  type K = { label: string; sub: string; n: number; href: string; roles: string[]; icon: Parameters<typeof Icon>[0]["name"]; tint: string; color: string };
  const rows: K[] = [
    { label: "Waiting for checking", sub: "Content awaiting review", n: review, href: "/admin/check", roles: ["reviewer", "superadmin"], icon: "checkfile", tint: "#fcefd6", color: "#b7771e" },
    { label: "Payments to verify", sub: "Check against the account first", n: pay.count ?? 0, href: "/admin/students?tab=payments", roles: ["superadmin"], icon: "card", tint: "#dcf1ef", color: "#12857f" },
    { label: "Student reports", sub: "MCQ problems students reported", n: rep.count ?? 0, href: "/admin/students?tab=reports", roles: ["superadmin"], icon: "flag", tint: "#fbe4e1", color: "#b4372d" },
    { label: "Review reports", sub: "What the student reviewers said", n: said.count ?? 0, href: "/admin/review/reports", roles: ["author", "superadmin"], icon: "flag", tint: "#e8f1ff", color: "#0b57d9" },
    { label: "Notes that failed to prepare", sub: "Re-upload as a text PDF", n: failed.count ?? 0, href: "/admin/content/notes", roles: ["author", "reviewer", "superadmin"], icon: "alert", tint: "#fbe4e1", color: "#b4372d" },
  ];
  const allOk = conn?.database === "connected" && conn.storage === "connected" && conn.ai === "connected";
  return (
    <>
      <div className="page-head"><div><h1>What needs attention today</h1></div></div>
      <div className="stack" style={{ gap: 20 }}>
        <div className="kpis">
          {rows.filter((r) => mine(r.roles)).map((r) => (
            <Link key={r.label} href={r.href} className={`card kpi${r.n === 0 ? " zero" : ""}`}>
              <span className="icon-tile" style={{ background: r.tint, color: r.color }}><Icon name={r.icon} size={26} /></span>
              <span><b>{r.n}</b><h3>{r.label}</h3><span className="muted small">{r.n === 0 ? "All clear" : r.sub}</span></span>
            </Link>
          ))}
        </div>
        {boss && (
          <section className="card" aria-label="Student preview">
            <h2>See the website as a student</h2><p className="muted">Read only. Nothing is saved, started or paid while you look, and a bar on every page lets you leave.</p>
            <form method="post" action="/admin/student-preview" className="inline-form">
              {(["free", "monthly", "yearly"] as const).map((p) => <button key={p} className="btn-ghost" name="plan" value={p}>{`${p[0].toUpperCase()}${p.slice(1)} view`}</button>)}
            </form>
          </section>)}
        {(cleanup.data?.length ?? 0) > 0 && (
          <div className="card"><b className="status-err">Clean-up problems</b>
            <ul className="list">{cleanup.data!.map((x, i) => <li key={i}>{`Clean-up on ${pktDayTime(x.created_at)}`}</li>)}</ul>
          </div>
        )}
        {conn && <section className="card status-strip" aria-label="Connection status">
          <div><h2>Is everything connected?</h2><span className="muted small">{allOk ? "All services working" : "Something here is not set up yet"}</span></div>
          {([["Database", "db", conn.database], ["File storage (R2)", "cloud", conn.storage], ["AI", "cpu", conn.ai]] as const).map(([label, icon, c]) => (
            <div key={label} className="status-item"><span className={`dot ${dot(c)}`} /><span className="icon-tile sm" style={{ background: "var(--surface-2)", color: "var(--navy-700)" }}><Icon name={icon} size={20} /></span>
              <div><b>{`${label}:`}</b> <span className={cls(c)}>{connLabel[c]}</span></div></div>))}
        </section>}
        {boss && (
          <form action={cleanupNow} className="inline-form"><SubmitButton className="btn-ghost" busy="Cleaning up…">Run clean-up now</SubmitButton>
            <span className="muted small">Runs by itself every night. It removes deleted files after their grace period and old payment screenshots.</span></form>
        )}
      </div>
    </>
  );
}

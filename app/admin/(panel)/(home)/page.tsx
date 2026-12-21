import Link from "next/link";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanupNow } from "../actions";
import { connectionStatus, connLabel, type Conn } from "@/lib/admin/status";

const cls = (c: Conn) => (c === "connected" ? "status-ok" : c === "error" ? "status-err" : "status-off");
const dot = (c: Conn) => (c === "connected" ? "ok" : c === "error" ? "err" : "off");

export default async function AdminHome() {
  const viewer = await requireAdmin();
  const db = createAdminClient();
  const head = (t: string) => db.from(t).select("id", { count: "exact", head: true });
  const [pay, m, n, c, k, ed, rep, failed, failedC, orphanN, chapters, linked, cleanup, conn] = await Promise.all([
    head("payments").eq("status", "pending"),
    head("mcqs").eq("status", "waiting_for_checking"), head("notes").eq("status", "waiting_for_checking"),
    head("textbook_chapters").eq("status", "waiting_for_checking"), head("mock_exams").eq("status", "waiting_for_checking"),
    head("content_edits").eq("status", "waiting_for_checking"),
    head("content_reports").eq("status", "open"),
    head("notes").eq("text_status", "failed").neq("status", "removed"),
    head("textbook_chapters").eq("text_status", "failed").neq("status", "removed"),
    head("notes").is("topic_id", null).neq("status", "removed"),
    db.from("textbook_chapters").select("id").neq("status", "removed"),
    db.from("chapter_topics").select("chapter_id"),
    db.from("ops_log").select("kind, created_at").eq("ok", false).eq("kind", "cleanup").order("created_at", { ascending: false }).limit(3),
    connectionStatus(),
  ]);
  const linkedIds = new Set((linked.data ?? []).map((x) => x.chapter_id));
  const orphanChapters = (chapters.data ?? []).filter((x) => !linkedIds.has(x.id)).length;
  const review = (m.count ?? 0) + (n.count ?? 0) + (c.count ?? 0) + (k.count ?? 0) + (ed.count ?? 0);
  const orphans = (orphanN.count ?? 0) + orphanChapters;
  const failedAll = (failed.count ?? 0) + (failedC.count ?? 0);

  type K = { label: string; sub: string; n: number; href: string; roles: string[]; icon: Parameters<typeof Icon>[0]["name"]; tint: string; color: string };
  const rows: K[] = [
    { label: "Waiting for checking", sub: "Content awaiting review", n: review, href: "/admin/check", roles: ["reviewer", "superadmin"], icon: "checkfile", tint: "#fcefd6", color: "#b7771e" },
    { label: "Payments to verify", sub: "Check against the account first", n: pay.count ?? 0, href: "/admin/students?tab=payments", roles: ["operations", "superadmin"], icon: "card", tint: "#dcf1ef", color: "#12857f" },
    { label: "Student reports", sub: "MCQ problems students reported", n: rep.count ?? 0, href: "/admin/students?tab=reports", roles: ["operations", "superadmin"], icon: "flag", tint: "#fbe4e1", color: "#b4372d" },
    { label: "Notes that failed to prepare", sub: "Re-upload as a text PDF", n: failedAll, href: "/admin/content/notes", roles: ["author", "reviewer", "superadmin"], icon: "alert", tint: "#fbe4e1", color: "#b4372d" },
    { label: "Items attached to no topic", sub: "Tick them to a topic", n: orphans, href: "/admin/content/notes", roles: ["author", "reviewer", "superadmin"], icon: "file", tint: "#e8edfb", color: "#1c3f95" },
  ];
  const allOk = conn.database === "connected" && conn.storage === "connected" && conn.ai === "connected";
  return (
    <>
      <div className="page-head"><div><h1>What needs attention today</h1><p className="muted">Assalam-o-Alaikum, {viewer.name.split(" ")[0]}. Here is what is waiting on CME Pakistan.</p></div></div>
      <div className="stack" style={{ gap: 20 }}>
        <div className="kpis">
          {rows.filter((r) => r.roles.includes(viewer.role)).map((r) => (
            <Link key={r.label} href={r.href} className={`card kpi${r.n === 0 ? " zero" : ""}`}>
              <span className="icon-tile" style={{ background: r.tint, color: r.color }}><Icon name={r.icon} size={26} /></span>
              <span><b>{r.n === 0 ? "0" : r.n}</b><h3>{r.label}</h3><span className="muted small">{r.n === 0 ? "All clear" : r.sub}</span><br /><span className="link">View all <Icon name="arrow" size={14} /></span></span>
            </Link>
          ))}
        </div>
        {(cleanup.data?.length ?? 0) > 0 && (
          <div className="card"><b className="status-err">Clean-up problems</b>
            <ul className="list">{cleanup.data!.map((x, i) => <li key={i}>{x.kind} — {new Date(x.created_at).toLocaleString("en-GB")}</li>)}</ul>
          </div>
        )}
        <section className="card status-strip" aria-label="Connection status">
          <div><h2 style={{ fontSize: 18 }}>Is everything connected?</h2><span className="muted small">{allOk ? "All services working" : "Something is not set up yet — see below"}</span></div>
          {([["Database", "db", conn.database], ["File storage (R2)", "cloud", conn.storage], ["AI", "cpu", conn.ai]] as const).map(([label, icon, c]) => (
            <div key={label} className="status-item"><span className={`dot ${dot(c)}`} /><span className="icon-tile sm" style={{ background: "var(--surface-2)", color: "var(--navy-700)" }}><Icon name={icon} size={20} /></span>
              <div><b>{label}:</b> <span className={cls(c)}>{connLabel[c]}</span></div></div>))}
          <div className="status-item"><span className="dot off" /><div><b>Last backup:</b> <span className="status-off">Not set up yet</span></div></div>
        </section>
        {viewer.role === "superadmin" && (
          <form action={cleanupNow} className="inline-form"><button className="btn-ghost">Run clean-up now</button>
            <span className="muted small">Also runs by itself every night: removes deleted files after their grace period and old payment screenshots.</span></form>
        )}
      </div>
    </>
  );
}

import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanupNow } from "./actions";
import { connectionStatus, connLabel, type Conn } from "@/lib/admin/status";

const cls = (c: Conn) => (c === "connected" ? "status-ok" : c === "error" ? "status-err" : "status-off");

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
    db.from("ops_log").select("kind, created_at").eq("ok", false).order("created_at", { ascending: false }).limit(3),
    connectionStatus(),
  ]);
  const linkedIds = new Set((linked.data ?? []).map((x) => x.chapter_id));
  const orphanChapters = (chapters.data ?? []).filter((x) => !linkedIds.has(x.id)).length;
  const review = (m.count ?? 0) + (n.count ?? 0) + (c.count ?? 0) + (k.count ?? 0) + (ed.count ?? 0);
  const orphans = (orphanN.count ?? 0) + orphanChapters;
  const failedAll = (failed.count ?? 0) + (failedC.count ?? 0);

  const rows: { label: string; n: number; href: string; roles: string[] }[] = [
    { label: "Payments to check", n: pay.count ?? 0, href: "/admin/students", roles: ["operations", "superadmin"] },
    { label: "Content waiting for checking", n: review, href: "/admin/check", roles: ["reviewer", "superadmin"] },
    { label: "Student reports to look at", n: rep.count ?? 0, href: "/admin/students?tab=reports", roles: ["operations", "superadmin"] },
    { label: "Notes that failed to prepare", n: failedAll, href: "/admin/content/notes", roles: ["author", "reviewer", "superadmin"] },
    { label: "Items attached to no topic", n: orphans, href: "/admin/content/notes", roles: ["author", "reviewer", "superadmin"] },
  ];
  return (
    <>
      <div className="page-head"><h1>What needs attention today</h1></div>
      <div className="stack">
        {rows.filter((r) => r.roles.includes(viewer.role)).map((r) => (
          <Link key={r.label} href={r.href} className="card attn">
            <span>{r.label}</span><b>{r.n === 0 ? "All clear" : r.n}</b>
          </Link>
        ))}
        {(cleanup.data?.length ?? 0) > 0 && (
          <div className="card"><b className="status-err">Clean-up problems</b>
            <ul className="list">{cleanup.data!.map((x, i) => <li key={i}>{x.kind} — {new Date(x.created_at).toLocaleString("en-GB")}</li>)}</ul>
          </div>
        )}
        <section className="card" aria-label="Connection status">
          <h2 style={{ fontSize: 20 }}>Is everything connected?</h2>
          <ul className="list">
            <li>Database: <span className={cls(conn.database)}>{connLabel[conn.database]}</span></li>
            <li>File storage (R2): <span className={cls(conn.storage)}>{connLabel[conn.storage]}</span></li>
            <li>AI: <span className={cls(conn.ai)}>{connLabel[conn.ai]}</span></li>
            <li>Last backup: <span className="status-off">Not set up yet</span></li>
          </ul>
          {viewer.role === "superadmin" && (
            <form action={cleanupNow}><button className="btn-ghost">Run clean-up now</button>
              <span className="muted"> (also runs by itself every night)</span></form>
          )}
        </section>
      </div>
    </>
  );
}

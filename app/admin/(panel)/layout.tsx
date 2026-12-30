import { logout } from "@/app/(auth)/actions";
import { requireAdmin, ROLE_NAME, type AdminRole } from "@/lib/auth/admin";
import { SubmitButton } from "@/components/Form";
import { NavPulse } from "@/components/NavPulse";
import { createAdminClient } from "@/lib/supabase/admin";
import { Icon } from "@/components/Icon";
import { Waiting } from "@/components/Waiting";
import { Wordmark } from "@/components/Wordmark";
import { AdminNav } from "./AdminNav";
import { Sending } from "./Sending";

export const dynamic = "force-dynamic";

const SECTIONS: { href: string; label: string; roles: AdminRole[]; badge?: "payments" | "review" | "reports" }[] = [
  { href: "/admin", label: "Home", roles: ["author", "reviewer", "operations", "superadmin"] },
  { href: "/admin/content", label: "Content", roles: ["author", "reviewer", "superadmin"] },
  { href: "/admin/check", label: "Check & Publish", roles: ["reviewer", "superadmin"], badge: "review" },
  { href: "/admin/students", label: "Students", roles: ["operations", "superadmin"], badge: "payments" },
  { href: "/admin/settings", label: "Settings", roles: ["superadmin"] },
];

/** Only what this role works on is counted. */
async function counts(role: AdminRole) {
  const db = createAdminClient(), checks = role === "reviewer" || role === "superadmin", ops = role === "operations" || role === "superadmin";
  const w = (t: string) => db.from(t).select("id", { count: "exact", head: true }).eq("status", "waiting_for_checking");
  const [m, n, c, k, e, p, r] = await Promise.all([
    ...["mcqs", "notes", "flashcards", "mock_exams", "content_edits"].map((t) => (checks ? w(t) : { count: 0 })),
    ops ? db.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending") : { count: 0 },
    ops ? db.from("content_reports").select("id", { count: "exact", head: true }).eq("status", "open") : { count: 0 },
  ]);
  return {
    review: (m.count ?? 0) + (n.count ?? 0) + (c.count ?? 0) + (k.count ?? 0) + (e.count ?? 0),
    payments: (p.count ?? 0) + (r.count ?? 0),
  };
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  const badges = await counts(viewer.role);
  const items = SECTIONS.filter((s) => s.roles.includes(viewer.role)).map((s) => ({
    href: s.href, label: s.label, badge: s.badge === "review" ? badges.review : s.badge === "payments" ? badges.payments : 0,
  }));
  return (
    <div className="shell admin">
      <NavPulse />
      <aside className="sidebar admin-side" aria-label="Admin sidebar">
        <Wordmark width={176} />
        <AdminNav items={items} />
        <div className="nav-spacer" />
        <div className="side-user"><span className="avatar" aria-hidden="true">{viewer.name.trim().charAt(0).toUpperCase() || "?"}</span><span><b>{viewer.name}</b><small>{ROLE_NAME[viewer.role]}</small></span>
          <form action={logout}><SubmitButton className="icon-btn" busy={null} aria-label="Log out" title="Log out"><Icon name="logout" size={18} /></SubmitButton></form></div>
      </aside>
      <div className="main">
        <nav className="admin-top" aria-label="Admin sections">
          <AdminNav items={items} horizontal />
          <form action={logout}><SubmitButton className="nav-link" busy={null} aria-label="Log out"><Icon name="logout" size={18} /></SubmitButton></form>
        </nav>
        <main className="content"><Waiting /><Sending />{children}</main>
      </div>
    </div>
  );
}

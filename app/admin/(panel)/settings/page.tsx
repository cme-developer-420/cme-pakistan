import { pktDayTime } from "@/lib/time";
import { requireAdmin, ROLE_NAME, type AdminRole } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectionStatus, connLabel } from "@/lib/admin/status";
import { ContactForm, TeamForms, type Member } from "./Forms";

const SENTENCES: Record<string, string> = {
  "content.published": "published", "content.hidden": "hid", "content.removed": "removed",
  "content.waiting_for_checking": "sent for checking", "content.draft": "moved back to draft",
  "settings.changed": "changed a setting", "payment.verified": "verified a payment", "payment.rejected": "rejected a payment",
  "plan.activated": "activated a plan", "team.role_changed": "changed a team role", "profile.access_changed": "changed access",
  "team.device_remembered": "let a device skip the code for 30 days", "team.devices_forgotten": "made devices ask for the code again", "review.reported": "sent a review report", "team.preview_started": "previewed the website as a student",
};
const GUIDE: Record<AdminRole, string> = {
  superadmin: "Everything: students, payments, promo codes, content, publishing, settings and the team.",
  author: "Topics, notes, MCQs, mock exams and flashcards, and sending them for checking. Nothing else.",
  reviewer: "Reads the content, checks it and publishes what others wrote.",
  student_review: "Reads notes, MCQs and flashcards and reports whether they are right. Cannot change, publish or download anything.",
};

export default async function SettingsPage() {
  const viewer = await requireAdmin(["superadmin"]);
  const db = createAdminClient();
  const [{ data: settings }, { data: people }, { data: names }, { data: log }, { data: kept }, conn] = await Promise.all([
    db.from("site_settings").select("key, value"),
    db.from("profiles").select("id, display_name, role").neq("role", "student").eq("account_status", "active").order("created_at"), // closed accounts are not team members
    db.from("profiles").select("id, display_name").neq("role", "student"),
    db.from("audit_log").select("id, action, target_type, created_at, actor_id").order("created_at", { ascending: false }).limit(40),
    db.from("devices").select("student_id").is("revoked_at", null).gt("code_remembered_until", new Date().toISOString()),
    connectionStatus(),
  ]);
  const team: Member[] = await Promise.all((people ?? []).map(async (p) => ({
    id: p.id, name: p.display_name, role: p.role, me: p.id === viewer.id, devices: (kept ?? []).filter((d) => d.student_id === p.id).length,
    email: (await db.auth.admin.getUserById(p.id)).data.user?.email ?? "",
  })));
  const s = Object.fromEntries((settings ?? []).map((x) => [x.key, x.value]));
  const who = Object.fromEntries((names ?? []).map((t) => [t.id, t.display_name]));
  return (
    <>
      <div className="page-head"><h1>Settings</h1></div>
      <div className="stack">
        <ContactForm s={s} />
        <section className="card" aria-label="Team members and roles">
          <h2>Team members and roles</h2>
          <TeamForms team={team} roles={(["superadmin", "author", "reviewer", "student_review"] as AdminRole[]).map((r) => [r, ROLE_NAME[r], GUIDE[r]])} />
        </section>

        <section className="card">
          <h2>Is everything connected?</h2>
          <ul className="list">
            <li>{`Database: ${connLabel[conn.database]}`}</li><li>{`File storage (R2): ${connLabel[conn.storage]}`}</li>
            <li>{`AI: ${connLabel[conn.ai]}`}</li>
          </ul>
        </section>

        <section className="card">
          <h2>Activity log</h2>
          <ul className="list log">
            {log?.map((l) => (
              <li key={l.id}>{`${pktDayTime(l.created_at)}: ${who[l.actor_id ?? ""] ?? "Someone"} ${SENTENCES[l.action] ?? l.action} (${l.target_type ?? ""})`}</li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

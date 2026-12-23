import { pktDayTime } from "@/lib/time";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectionStatus, connLabel } from "@/lib/admin/status";
import { saveSettings, setRole } from "./actions";

const SENTENCES: Record<string, string> = {
  "content.published": "published", "content.hidden": "hid", "content.removed": "removed",
  "content.waiting_for_checking": "sent for checking", "content.draft": "moved back to draft",
  "settings.changed": "changed a setting", "payment.verified": "verified a payment", "payment.rejected": "rejected a payment",
  "plan.activated": "activated a plan", "team.role_changed": "changed a team role", "profile.access_changed": "changed access",
};

export default async function SettingsPage() {
  const viewer = await requireAdmin(["operations", "superadmin"]);
  const db = createAdminClient();
  const [{ data: settings }, { data: team }, { data: log }, conn] = await Promise.all([
    db.from("site_settings").select("key, value"),
    db.from("profiles").select("id, display_name, role").neq("role", "student").order("display_name"),
    db.from("audit_log").select("id, action, target_type, created_at, actor_id").order("created_at", { ascending: false }).limit(40),
    connectionStatus(),
  ]);
  const s = Object.fromEntries((settings ?? []).map((x) => [x.key, x.value]));
  const names = Object.fromEntries((team ?? []).map((t) => [t.id, t.display_name]));
  return (
    <>
      <div className="page-head"><h1>Settings</h1></div>
      <div className="stack">
        <form action={saveSettings} className="card form">
          <h2>Contact and payment details</h2>
          <p className="muted">Shown to students on the payment page and on “Talk to a real person” as soon as you save. A field left empty is not shown.</p>
          <label>“Talk to a real person” number<input name="contact_number" defaultValue={s.contact_number} /></label>
          <div className="field-row">
            <label>Hours you answer<input name="contact_hours" defaultValue={s.contact_hours} placeholder="Monday to Saturday, 10 am to 8 pm" /></label>
            <label>How soon students hear back<input name="contact_reply" defaultValue={s.contact_reply} placeholder="Within one working day" /></label>
          </div>
          <label>Bank account details<textarea name="bank_details" defaultValue={s.bank_details} /><small className="muted">One detail on each line, for example the title, the account number and the IBAN. Students get a Copy button on every line.</small></label>
          <label>Easypaisa details<textarea name="easypaisa_details" defaultValue={s.easypaisa_details} /></label>
          <button className="btn-primary">Save</button>
        </form>

        <form action={saveSettings} className="card form" aria-label="Flashcards">
          <h2>Flashcards</h2>
          <p className="muted">How many cards a student may start for the first time each day. Cards that come back for review are not limited. While this is empty, no card can be published.</p>
          <label>New flashcards a day<input name="flashcard_new_per_day" type="number" min={1} max={999} defaultValue={s.flashcard_new_per_day} /></label>
          <button className="btn-primary">Save</button>
        </form>

        {viewer.role === "superadmin" && (
          <section className="card">
            <h2>Team members and roles</h2>
            <p className="muted">The person must create an account on the site first. Roles: Author, Reviewer, Operations, Superadmin, or Student (removes team access).</p>
            <div className="table-wrap"><table className="t"><tbody>
              {team?.map((t) => <tr key={t.id}><td>{t.display_name}</td><td>{t.role}</td></tr>)}
            </tbody></table></div>
            <form action={setRole} className="form">
              <div className="field-row">
                <label>Their email<input name="email" type="email" required /></label>
                <label>Role<select name="role" defaultValue="author">
                  <option value="author">Author</option><option value="reviewer">Reviewer</option>
                  <option value="operations">Operations</option><option value="superadmin">Superadmin</option>
                  <option value="student">Student (no team access)</option>
                </select></label>
              </div>
              <button className="btn-primary">Save role</button>
            </form>
          </section>
        )}

        <section className="card">
          <h2>Is everything connected?</h2>
          <ul className="list">
            <li>{`Database: ${connLabel[conn.database]}`}</li><li>{`File storage (R2): ${connLabel[conn.storage]}`}</li>
            <li>{`AI: ${connLabel[conn.ai]}`}</li><li>Last backup: Not set up yet</li>
          </ul>
        </section>

        <section className="card">
          <h2>Activity log</h2>
          <ul className="list log">
            {log?.map((l) => (
              <li key={l.id}>{`${pktDayTime(l.created_at)}: ${names[l.actor_id ?? ""] ?? "Someone"} ${SENTENCES[l.action] ?? l.action} (${l.target_type ?? ""})`}</li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

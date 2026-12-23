import { SubmitButton } from "@/components/Form";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { mockLifecycle, scopeOptions } from "./actions";
import { MockForm } from "./MockForm";

export default async function MocksPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]);
  const sp = await searchParams;
  const db = createAdminClient();
  const [{ data: mocks }, { data: set }, scopes] = await Promise.all([
    db.from("mock_exams").select("id,title,status,question_count,time_limit_minutes,scope").neq("status", "removed").order("created_at", { ascending: false }),
    db.from("site_settings").select("key,value").in("key", ["mock_default_question_count", "mock_default_minutes"]),
    scopeOptions(),
  ]);
  const s = Object.fromEntries((set ?? []).map((x) => [x.key, x.value]));
  const canEdit = v.role === "author" || v.role === "superadmin";
  const btn = (id: string, op: string, label: string) => <form key={op} action={mockLifecycle} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={op} /><SubmitButton className="btn-ghost">{label}</SubmitButton></form>;
  return (
    <div className="stack">
      {sp.created && <p className="status-ok">Mock exam saved.</p>}
      <div className="card table-wrap"><table className="t"><thead><tr><th>Mock exam</th><th>Scope</th><th>Questions</th><th>Minutes</th><th>Status</th><th /></tr></thead><tbody>
        {mocks?.map((m) => (
          <tr key={m.id}><td><b>{m.title}</b></td><td>{(m.scope as { label?: string }).label}</td><td>{m.question_count}</td><td>{m.time_limit_minutes}</td>
            <td><span className={`status-pill ${m.status}`}>{m.status.replaceAll("_", " ")}</span></td>
            <td>{canEdit && <div className="inline-form">{m.status === "draft" && btn(m.id, "submit", "Send for checking")}{m.status === "published" && btn(m.id, "hide", "Hide")}{m.status === "hidden" && btn(m.id, "unhide", "Show")}{btn(m.id, "remove", "Remove")}</div>}</td></tr>
        ))}
        {!mocks?.length && <tr><td colSpan={6} className="muted">No mock exams yet.</td></tr>}
      </tbody></table></div>
      {canEdit && <MockForm scopes={scopes.map((x) => x.label)} defCount={s.mock_default_question_count || "50"} defMinutes={s.mock_default_minutes || "60"} />}
    </div>
  );
}

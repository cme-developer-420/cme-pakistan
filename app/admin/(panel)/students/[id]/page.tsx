import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ConfirmButton } from "@/components/ConfirmButton";
import { addSupportNote, grantPlan, resetDevices, setSuspended } from "../actions";

const pkt = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);

export default async function StudentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; granted?: string }> }) {
  await requireAdmin(["operations", "superadmin"]);
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createAdminClient();
  const { data: p } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!p || p.role !== "student") notFound();
  const today = pkt(), month = today.slice(0, 7);
  const [{ data: subs }, { data: devices }, { data: usage }, { data: notes }, { data: pays }, { data: promos }] = await Promise.all([
    db.from("subscriptions").select("plan, starts_at, ends_at, reason").eq("student_id", id).order("ends_at", { ascending: false }).limit(5),
    db.from("devices").select("device_class, last_seen_at").eq("student_id", id).is("revoked_at", null),
    db.from("ai_usage").select("day, count").eq("student_id", id).gte("day", `${month}-01`),
    db.from("support_notes").select("note, created_at").eq("student_id", id).order("created_at", { ascending: false }).limit(20),
    db.from("payments").select("id, plan, amount_pkr, method, status, created_at").eq("student_id", id).order("created_at", { ascending: false }).limit(10),
    db.from("promo_redemptions").select("code, discount_percent, plan, amount_pkr, payment_id, status, created_at").eq("student_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  const promoOf = new Map((promos ?? []).filter((r) => r.payment_id).map((r) => [r.payment_id, r]));
  const history = [
    ...(pays ?? []).map((x) => ({ at: x.created_at, text: `${x.plan} Rs ${x.amount_pkr} — ${x.method === "bank" ? "bank" : "Easypaisa"} — ${x.status}`, promo: promoOf.get(x.id) })),
    ...(promos ?? []).filter((r) => !r.payment_id).map((r) => ({ at: r.created_at, text: `${r.plan} Rs 0 — no payment — ${r.status === "applied" ? "plan given" : r.status}`, promo: r })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const aiToday = (usage ?? []).filter((u) => u.day === today).reduce((a, u) => a + u.count, 0);
  const aiMonth = (usage ?? []).reduce((a, u) => a + u.count, 0);
  const field = { minHeight: 44, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 10 } as const;
  return (
    <div className="stack">
      <p><Link href="/admin/students">← All students</Link></p>
      <h2 style={{ fontSize: 24 }}>{p.display_name}</h2>
      {sp.granted && <p className="status-ok">Plan updated and logged.</p>}{sp.error && <p className="error" role="alert">{sp.error}</p>}
      <section className="card"><ul className="list">
        <li>WhatsApp: {p.whatsapp}</li><li>{p.college} · {p.university} · {p.year}</li>
        <li>Account: <b>{p.account_status}</b> · joined {new Date(p.created_at).toLocaleDateString("en-GB")}</li>
        <li>AI used: today {aiToday}, this month {aiMonth}</li>
        <li>Devices: {devices?.length ? devices.map((d) => `${d.device_class} (seen ${new Date(d.last_seen_at).toLocaleDateString("en-GB")})`).join(", ") : "none signed in"}</li>
      </ul>
        <div className="inline-form">
          <form action={resetDevices}><input type="hidden" name="id" value={id} /><ConfirmButton message="Sign this student out of both devices?" className="btn-ghost">Reset devices</ConfirmButton></form>
          <form action={setSuspended}><input type="hidden" name="id" value={id} /><input type="hidden" name="suspend" value={p.account_status === "active" ? "1" : "0"} />
            <ConfirmButton message={p.account_status === "active" ? "Suspend this account? They are signed out and cannot log in." : "Reactivate this account?"} className={p.account_status === "active" ? "btn-danger" : "btn-ghost"}>{p.account_status === "active" ? "Suspend account" : "Reactivate account"}</ConfirmButton></form>
        </div>
      </section>
      <section className="card"><h3 style={{ fontSize: 18 }}>Plan</h3>
        <ul className="list">{subs?.map((s, i) => <li key={i}>{s.plan} — {new Date(s.starts_at).toLocaleDateString("en-GB")} to {new Date(s.ends_at).toLocaleDateString("en-GB")}{s.reason ? ` (${s.reason})` : ""}</li>)}{!subs?.length && <li className="muted">Free</li>}</ul>
        <form action={grantPlan} className="form"><input type="hidden" name="id" value={id} />
          <div className="field-row">
            <label>Plan<select name="plan" defaultValue="monthly"><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
            <label>Days to add<input name="days" type="number" min={1} max={800} defaultValue={30} style={field} /></label>
          </div>
          <label>Reason (required, logged)<input name="reason" required maxLength={300} /></label>
          <button className="btn-primary">Grant / extend plan</button>
        </form>
      </section>
      <section className="card"><h3 style={{ fontSize: 18 }}>Payment history</h3>
        <ul className="list">{history.map((x, i) => <li key={i}>{new Date(x.at).toLocaleDateString("en-GB")} — {x.text}{x.promo ? ` — promo ${x.promo.code} (${x.promo.discount_percent}% off)` : ""}</li>)}{!history.length && <li className="muted">None</li>}</ul></section>
      <section className="card"><h3 style={{ fontSize: 18 }}>Support notes</h3>
        <ul className="list">{notes?.map((n, i) => <li key={i}>{new Date(n.created_at).toLocaleDateString("en-GB")} — {n.note}</li>)}</ul>
        <form action={addSupportNote} className="form"><input type="hidden" name="id" value={id} /><label>Add a note<textarea name="note" /></label><button className="btn-ghost">Save note</button></form></section>
    </div>
  );
}

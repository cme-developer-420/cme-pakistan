import { SubmitButton } from "@/components/Form";
import { pktDay } from "@/lib/time";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { Icon } from "@/components/Icon";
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
    ...(pays ?? []).map((x) => ({ at: x.created_at, text: `${x.plan} Rs ${x.amount_pkr}, ${x.method === "bank" ? "bank" : "Easypaisa"}, ${x.status}`, promo: promoOf.get(x.id) })),
    ...(promos ?? []).filter((r) => !r.payment_id).map((r) => ({ at: r.created_at, text: `${r.plan} Rs 0, no payment, ${r.status === "applied" ? "plan given" : r.status}`, promo: r })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const aiToday = (usage ?? []).filter((u) => u.day === today).reduce((a, u) => a + u.count, 0);
  const aiMonth = (usage ?? []).reduce((a, u) => a + u.count, 0);
  const field = { minHeight: 44, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 10 } as const;
  return (
    <div className="stack">
      <Link href="/admin/students" className="back-link"><Icon name="back" size={16} /> All students</Link>
      <h1 className="page-title">{p.display_name}</h1>
      {sp.granted && <p className="status-ok">Plan updated and logged.</p>}{sp.error && <p className="error" role="alert">{sp.error}</p>}
      <section className="card"><ul className="list">
        <li>{`WhatsApp: ${p.whatsapp ?? ""}`}</li><li>{`${p.college ?? ""}, ${p.university ?? ""}, ${p.year ?? ""}`}</li>
        <li>Account: <b>{p.account_status}</b>{`, joined ${pktDay(p.created_at)}`}</li>
        <li>{`AI used: today ${aiToday}, this month ${aiMonth}`}</li>
        <li>{`Devices: ${devices?.length ? devices.map((d) => `${d.device_class} (seen ${pktDay(d.last_seen_at)})`).join(", ") : "none signed in"}`}</li>
      </ul>
        <div className="inline-form">
          <form action={resetDevices}><input type="hidden" name="id" value={id} /><ConfirmButton ask={{ title: "Reset the devices?", text: `${p.display_name} is signed out on the laptop and the phone and can log in on new ones.`, yes: "Reset devices" }} className="btn-ghost">Reset devices</ConfirmButton></form>
          <form action={setSuspended}><input type="hidden" name="id" value={id} /><input type="hidden" name="suspend" value={p.account_status === "active" ? "1" : "0"} />
            <ConfirmButton ask={p.account_status === "active" ? { title: "Suspend this account?", text: `${p.display_name} is signed out and cannot log in until you reactivate the account.`, yes: "Suspend account", danger: true } : { title: "Reactivate this account?", text: `${p.display_name} can log in again.`, yes: "Reactivate account" }} className={p.account_status === "active" ? "btn-danger" : "btn-ghost"}>{p.account_status === "active" ? "Suspend account" : "Reactivate account"}</ConfirmButton></form>
        </div>
      </section>
      <section className="card"><h3>Plan</h3>
        <ul className="list">{subs?.map((s, i) => <li key={i}>{`${s.plan ?? ""}, ${pktDay(s.starts_at)} to ${pktDay(s.ends_at)}${s.reason ? ` (${s.reason})` : ""}`}</li>)}{!subs?.length && <li className="muted">Free</li>}</ul>
        <form action={grantPlan} className="form"><input type="hidden" name="id" value={id} />
          <div className="field-row">
            <label>Plan<select name="plan" defaultValue="monthly"><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
            <label>Days to add<input name="days" type="number" min={1} max={800} defaultValue={30} style={field} /></label>
          </div>
          <label>Reason (required, logged)<input name="reason" required maxLength={300} /></label>
          <SubmitButton className="btn-primary" busy="Saving…">Grant / extend plan</SubmitButton>
        </form>
      </section>
      <section className="card"><h3>Payment history</h3>
        <ul className="list">{history.map((x, i) => <li key={i}>{`${pktDay(x.at)}: ${x.text}${x.promo ? `, promo ${x.promo.code} (${x.promo.discount_percent}% off)` : ""}`}</li>)}{!history.length && <li className="muted">None</li>}</ul></section>
      <section className="card"><h3>Support notes</h3>
        <ul className="list">{notes?.map((n, i) => <li key={i}>{`${pktDay(n.created_at)}: ${n.note ?? ""}`}</li>)}</ul>
        <form action={addSupportNote} className="form"><input type="hidden" name="id" value={id} /><label>Add a note<textarea name="note" required maxLength={1000} /></label><SubmitButton className="btn-ghost" busy="Saving…">Save note</SubmitButton></form></section>
    </div>
  );
}

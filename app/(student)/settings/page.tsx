import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { requireViewer } from "@/lib/auth/session";
import { PLAN_CONFIG } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { pktDay, pktDayTime } from "@/lib/time";
import { ProfileForm } from "./ProfileForm";

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const [{ data: p }, { data: sub }, { data: devices }] = await Promise.all([
    supabase.from("profiles").select("display_name, whatsapp, college, university, year").eq("id", viewer.id).single(),
    supabase.from("subscriptions").select("plan, ends_at").eq("student_id", viewer.id).gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1),
    supabase.from("devices").select("id, device_class, label, last_seen_at").eq("student_id", viewer.id).is("revoked_at", null),
  ]);
  return (
    <>
      <h1>Settings</h1>
      <div className="grid-topic" style={{ marginTop: 20 }}>
        <section className="card">
          <h2>Your profile</h2>
          <ProfileForm email={viewer.email} profile={{ name: p?.display_name ?? "", whatsapp: p?.whatsapp ?? "", college: p?.college ?? "", university: p?.university ?? "", year: p?.year ?? "" }} />
        </section>
        <div>
          <section className="card plan-now">
            <h2>{PLAN_CONFIG[viewer.plan].label} plan</h2>
            <p className="muted" style={{ margin: "4px 0 16px" }}>{sub?.[0] && viewer.plan !== "free" ? `Active until ${pktDay(sub[0].ends_at)}.` : "The free preview is open."}</p>
            <Link className="btn-link ghost" href="/plans">{viewer.plan === "free" ? "See plans" : "Plan and payments"}</Link>
          </section>
          <section className="card">
            <h2>Devices</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>Your account works on 1 laptop and 1 mobile or iPad.</p>
            <ul className="facts">
              {devices?.map((d) => <li key={d.id}><b>{d.device_class === "laptop" ? "Laptop" : "Mobile or iPad"}</b><span className="muted">Last used {pktDayTime(d.last_seen_at)}</span></li>)}
            </ul>
          </section>
          <form action={logout}><button className="btn-ghost">Log out</button></form>
        </div>
      </div>
    </>
  );
}

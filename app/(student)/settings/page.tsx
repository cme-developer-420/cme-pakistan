import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { Icon } from "@/components/Icon";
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
      <div className="set">
        <section className="ruled">
          <h2>Your profile</h2>
          <ProfileForm email={viewer.email} profile={{ name: p?.display_name ?? "", whatsapp: p?.whatsapp ?? "", college: p?.college ?? "", university: p?.university ?? "", year: p?.year ?? "" }} />
        </section>
        <div>
          <section className="ruled plan-now">
            <h2>{PLAN_CONFIG[viewer.plan].label} plan</h2>
            <p className="muted" style={{ margin: "4px 0 16px" }}>{sub?.[0] && viewer.plan !== "free" ? `Active until ${pktDay(sub[0].ends_at)}.` : "A preview of the notes and MCQs is open."}</p>
            <Link className="btn-link ghost" href="/plans">{viewer.plan === "free" ? "Compare plans" : "Plan and payments"}</Link>
          </section>
          <section className="ruled">
            <h2>Signed-in devices</h2>
            <p className="muted" style={{ margin: "4px 0 8px" }}>Your account works on 1 laptop and 1 mobile or iPad.</p>
            {devices?.map((d) => <div key={d.id} className="device"><Icon name={d.device_class === "laptop" ? "laptop" : "mobile"} size={22} /><span><b>{d.device_class === "laptop" ? "Laptop" : "Mobile or iPad"}</b><small>Last used {pktDayTime(d.last_seen_at)}</small></span></div>)}
            <form action={logout} style={{ marginTop: 16 }}><button className="btn-ghost"><Icon name="logout" size={17} />Log out of this device</button></form>
          </section>
          <section className="ruled">
            <h2>Password</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>To change it, log out and choose “Forgot password?” on the login page.</p>
          </section>
        </div>
      </div>
    </>
  );
}

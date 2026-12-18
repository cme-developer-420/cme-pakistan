import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PLAN_CONFIG } from "@/lib/plans";
import { logout } from "@/app/(auth)/actions";

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const [{ data: profile }, { data: sub }, { data: devices }] = await Promise.all([
    supabase.from("profiles").select("display_name, whatsapp, college, university, year").eq("id", viewer.id).single(),
    supabase.from("subscriptions").select("plan, ends_at").eq("student_id", viewer.id).gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1),
    supabase.from("devices").select("id, device_class, label, last_seen_at").eq("student_id", viewer.id).is("revoked_at", null),
  ]);
  return (
    <>
      <h1>Settings</h1>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 20 }}>Account</h2>
        <ul className="list">
          <li>{profile?.display_name} · {viewer.email}</li>
          <li className="muted">WhatsApp {profile?.whatsapp} · {profile?.college} · {profile?.university} · {profile?.year}</li>
        </ul>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 20 }}>Plan</h2>
        <p><span className="badge">{PLAN_CONFIG[viewer.plan].label}</span>{" "}
          {sub?.[0] && viewer.plan !== "free" ? `valid until ${new Date(sub[0].ends_at).toLocaleDateString("en-GB")}` : "Free preview"}</p>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 20 }}>Devices</h2>
        <p className="muted">1 laptop + 1 mobile/iPad per account.</p>
        <ul className="list">
          {devices?.map((d) => (
            <li key={d.id}>{d.device_class === "laptop" ? "Laptop" : "Mobile / iPad"} · last seen {new Date(d.last_seen_at).toLocaleString("en-GB")}</li>
          ))}
        </ul>
      </section>
      <form action={logout} style={{ marginTop: 20 }}><button className="btn-ghost">Log out</button></form>
    </>
  );
}

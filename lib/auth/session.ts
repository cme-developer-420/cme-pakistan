import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deviceIsActive } from "@/lib/auth/device";
import type { Plan } from "@/lib/plans";

export type Viewer = {
  id: string;
  email: string;
  name: string;
  role: "student" | "author" | "reviewer" | "operations" | "superadmin";
  plan: Plan;
  year: string;
};

/**
 * Server-side gate for every student page/action/route. Signed out, suspended, or an
 * un-registered/revoked device => signed out and sent to /login. The plan comes from the
 * database (my_plan()), never from the browser.
 */
export async function requireViewer(): Promise<Viewer> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: profile } = await supabase.from("profiles")
    .select("display_name, role, account_status, year").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.account_status !== "active") {
    await supabase.auth.signOut();
    redirect("/login?error=suspended");
  }
  if (!(await deviceIsActive(data.user.id))) {
    await supabase.auth.signOut();
    redirect("/login?error=device_signed_out");
  }
  const { data: plan } = await supabase.rpc("my_plan");
  return {
    id: data.user.id, email: data.user.email ?? "", name: profile.display_name,
    role: profile.role, year: profile.year,
    plan: (plan === "monthly" || plan === "yearly" ? plan : "free") as Plan,
  };
}

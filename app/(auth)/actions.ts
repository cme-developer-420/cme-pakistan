"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { registerDevice } from "@/lib/auth/device";
import { readSignup, validateSignup } from "@/lib/auth/validate";
import { allowRate, clientIp } from "@/lib/auth/session";

export type FormState = { error?: string; deviceClass?: "laptop" | "mobile"; email?: string };

async function finishLogin(userId: string, replace: boolean, email: string): Promise<FormState | null> {
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("account_status")
    .eq("id", userId).maybeSingle();
  if (!profile || profile.account_status !== "active") {
    await supabase.auth.signOut();
    return { error: "This account is suspended. Please use “Talk to a real person” to contact CME.", email };
  }
  const dev = await registerDevice(userId, replace);
  if (!dev.ok) {
    await supabase.auth.signOut();
    return {
      error: `This account is already signed in on another ${dev.deviceClass === "laptop" ? "laptop" : "mobile/iPad"}. Each account can use 1 laptop and 1 mobile/iPad.`,
      deviceClass: dev.deviceClass, email,
    };
  }
  return null;
}

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const input = readSignup(fd);
  const problem = validateSignup(input);
  if (problem) return { error: problem, email: input.email };
  if (!(await allowRate("signup", await clientIp()))) return { error: "Too many sign-ups from this connection. Please try again in an hour.", email: input.email };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email, password: input.password,
    options: { data: {
      name: input.name, whatsapp: input.whatsapp, college: input.college,
      university: input.university, year: input.year,
    } },
  });
  if (error) {
    const dup = /registered|exists/i.test(error.message);
    return { error: dup ? "An account with this email already exists. Please log in." : "Could not create the account. Please try again.", email: input.email };
  }
  if (!data.user || !data.session) {
    // Email confirmation is still ON in Supabase: no session is issued.
    return { error: "Account created, but email confirmation is switched on in Supabase. Ask the CME team to turn it off, then log in.", email: input.email };
  }
  const fail = await finishLogin(data.user.id, false, input.email);
  if (fail) return fail;
  redirect("/");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const replace = fd.get("replace") === "on";
  if (!email || !password) return { error: "Enter your email and password.", email };
  if (!(await allowRate("login", email))) return { error: "Too many login attempts. Please wait 15 minutes and try again.", email };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "Email or password is not correct.", email };
  const fail = await finishLogin(data.user.id, replace, email);
  if (fail) return fail;
  redirect("/");
}

let warmedAt = 0;

/**
 * Cold-start warm-up, fired in the background when the login/signup page opens. Server actions
 * run in the function of the page they are posted to, so this wakes the same function (and its
 * Supabase connection) that the login click uses. Returns nothing; touches the database at most
 * once a minute per instance, so repeated calls cost no extra queries.
 */
export async function warmUp(): Promise<void> {
  if (Date.now() - warmedAt < 60_000) return;
  warmedAt = Date.now();
  await createAdminClient().from("rate_hits").select("key", { head: true }).limit(1);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

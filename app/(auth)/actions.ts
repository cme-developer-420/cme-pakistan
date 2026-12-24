"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { registerDevice } from "@/lib/auth/device";
import { readSignup, validatePassword, validateSignup } from "@/lib/auth/validate";
import { allowRate, clientIp } from "@/lib/auth/session";

export type FormState = { error?: string; sent?: boolean; home?: "/" | "/admin"; deviceClass?: "laptop" | "mobile"; email?: string };

async function finishLogin(userId: string, replace: boolean, email: string): Promise<FormState> {
  const supabase = await createClient();
  const { data: profile, error } = await supabase.from("profiles").select("account_status, role")
    .eq("id", userId).maybeSingle();
  if (error) { // no answer from the database is not a suspension
    await supabase.auth.signOut({ scope: "local" });
    return { error: "We could not log you in just now. Please try again.", email };
  }
  if (!profile || profile.account_status !== "active") {
    await supabase.auth.signOut();
    return { error: "This account is suspended. Please use “Talk to a real person” to contact CME.", email };
  }
  const dev = await registerDevice(userId, replace);
  if (!dev.ok) {
    await supabase.auth.signOut({ scope: "local" }); // this attempt only: the devices already signed in stay
    return {
      error: `This account is already signed in on another ${dev.deviceClass === "laptop" ? "laptop" : "mobile/iPad"}. Each account can use 1 laptop and 1 mobile/iPad.`,
      deviceClass: dev.deviceClass, email,
    };
  }
  return { home: profile.role === "student" ? "/" : "/admin" }; // team accounts only ever see the admin panel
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
  const r = await finishLogin(data.user.id, false, input.email);
  if (!r.home) return r;
  redirect(r.home);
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
  const r = await finishLogin(data.user.id, replace, email);
  if (!r.home) return r;
  redirect(r.home);
}

/**
 * "Forgot password?": Supabase sends the email. The answer is the same whether or not the email has an account.
 * The link comes back to /auth/confirm, which must be in Supabase → Auth → Redirect URLs.
 */
export async function requestReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email address.", email };
  if (!(await allowRate("reset", email))) return { error: "A reset link was already requested a few times. Please check your inbox and spam folder, or try again in an hour.", email };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${h.get("x-forwarded-proto") ?? "http"}://${host}/auth/confirm` });
  if (error) {
    console.error("password reset email failed", error.code, error.message);
    return { error: "The reset email could not be sent right now. Please try again in an hour.", email };
  }
  return { sent: true, email };
}

/** Second half: only after /auth/confirm accepted an emailed link (short-lived cookie + recovery session). */
export async function setNewPassword(_: FormState, fd: FormData): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  const problem = validatePassword(password);
  if (problem) return { error: problem };
  const jar = await cookies();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || jar.get("cme_reset")?.value !== data.user.id) redirect("/forgot-password?error=expired");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "That is your current password. Please choose a new one." };
    if (error.code === "insufficient_aal") return { error: "Team accounts with the extra code cannot change the password here. Ask a superadmin." };
    return { error: "The password could not be changed. Please choose a different one or ask for a new link." };
  }
  jar.delete("cme_reset");
  await supabase.auth.signOut({ scope: "global" }); // every device signs in again with the new password
  redirect("/login?done=password");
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

/** Ends the session of this device only. Supabase would otherwise sign the account out everywhere. */
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

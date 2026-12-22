import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

const COOKIE = "cme_did";
export type DeviceClass = "laptop" | "mobile";

/** Phones and tablets (incl. iPad) share the single "mobile" slot; everything else is a laptop. */
export function classifyUserAgent(ua: string): DeviceClass {
  return /Mobi|Android|iPhone|iPad|iPod|Tablet/i.test(ua) ? "mobile" : "laptop";
}

const hash = (id: string) => createHash("sha256").update(id).digest("hex");

export async function currentDeviceClass(): Promise<DeviceClass> {
  return classifyUserAgent((await headers()).get("user-agent") ?? "");
}

export type DeviceResult = { ok: true } | { ok: false; deviceClass: DeviceClass };

/**
 * Called at login. A device is identified by a random httpOnly cookie (hashed in the DB).
 * Limit: 1 laptop + 1 mobile/iPad, also enforced by a unique index. With replace=true the
 * other device of the same class is signed out (revoked) first.
 */
export async function registerDevice(userId: string, replace: boolean): Promise<DeviceResult> {
  const store = await cookies();
  let id = store.get(COOKIE)?.value;
  if (!id) id = randomBytes(24).toString("hex");
  store.set(COOKIE, id, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: 60 * 60 * 24 * 400,
  });
  const fp = hash(id);
  const cls = await currentDeviceClass();
  const db = createAdminClient();

  const { data: mine } = await db.from("devices").select("id").eq("student_id", userId)
    .eq("fingerprint_hash", fp).is("revoked_at", null).maybeSingle();
  if (mine) {
    await db.from("devices").update({ last_seen_at: new Date().toISOString() }).eq("id", mine.id);
    return { ok: true };
  }
  const { data: taken } = await db.from("devices").select("id").eq("student_id", userId)
    .eq("device_class", cls).is("revoked_at", null);
  if (taken?.length) {
    if (!replace) return { ok: false, deviceClass: cls };
    await db.from("devices").update({ revoked_at: new Date().toISOString() })
      .eq("student_id", userId).eq("device_class", cls).is("revoked_at", null);
  }
  const { error } = await db.from("devices").insert({
    student_id: userId, device_class: cls, fingerprint_hash: fp,
    label: (await headers()).get("user-agent")?.slice(0, 120) ?? null,
  });
  if (error) return { ok: false, deviceClass: cls }; // lost a race against the unique index
  return { ok: true };
}

/** Per-request check: is this browser still a registered, active device of the user? */
export async function deviceIsActive(userId: string): Promise<boolean> {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id) return false;
  const db = createAdminClient();
  const { data, error } = await db.from("devices").select("id,last_seen_at").eq("student_id", userId)
    .eq("fingerprint_hash", hash(id)).is("revoked_at", null).maybeSingle();
  if (error) throw new Error("Device lookup failed"); // refuse the request, but do not sign the student out
  if (!data) return false;
  if (Date.now() - new Date(data.last_seen_at).getTime() > 10 * 60_000) {
    await db.from("devices").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
  }
  return true;
}

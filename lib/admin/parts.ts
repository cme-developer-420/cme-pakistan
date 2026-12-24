import { r2Get, r2Put } from "@/lib/r2";

/**
 * The host refuses a request over 4.5 MB, so a bigger file reaches us in parts before its form does (components/Form.tsx).
 * The parts wait in R2 under the person who sent them, so pressing a button again does not send the file again;
 * the nightly clean-up removes them after a day.
 */
export const PARTS = "uploads/";
export const MAX_PART = 2 * 1024 * 1024, MAX_PARTS = 24;
const UUID = /^[0-9a-f-]{36}$/;
const keyOf = (owner: string, id: string, n: number) => `${PARTS}${owner}/${id}/${n}`;

export async function savePart(owner: string, id: string, n: number, body: Uint8Array): Promise<boolean> {
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n >= MAX_PARTS || !body.length || body.length > MAX_PART) return false;
  await r2Put(keyOf(owner, id, n), body, "application/octet-stream");
  return true;
}

/** The file chosen in this field, whether it came with the form or in parts. null = none was chosen. */
export async function fileFrom(fd: FormData, field: string, owner: string): Promise<File | null> {
  const f = fd.get(field);
  if (f instanceof File && f.size > 0) return f;
  const ref = fd.get(`${field}_parts`);
  if (typeof ref !== "string") return null;
  let p: { id?: unknown; n?: unknown; name?: unknown; type?: unknown };
  try { p = JSON.parse(ref); } catch { return null; }
  const { id, n } = p;
  if (typeof id !== "string" || !UUID.test(id) || typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_PARTS) return null;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => r2Get(keyOf(owner, id, i)))).catch(() => null);
  if (!parts) return null; // older than a day: already cleaned up
  return new File(parts as Uint8Array<ArrayBuffer>[], String(p.name ?? "file").slice(0, 200), { type: String(p.type ?? "") });
}

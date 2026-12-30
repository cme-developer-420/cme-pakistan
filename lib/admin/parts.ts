import { r2Delete, r2Get, r2Put } from "@/lib/r2";

/**
 * The host refuses a request over 4.5 MB, so a bigger file reaches us in parts before its form does (components/send-file.ts).
 * The parts wait in R2 under the person who sent them, so pressing a button again does not send the file again;
 * the nightly clean-up removes them after a day.
 */
export const PARTS = "uploads/";
export const MAX_PART = 2 * 1024 * 1024, MAX_PARTS = 160; // 40 MB in parts of 256 KB; a tab opened before that sends larger ones
const UUID = /^[0-9a-f-]{36}$/;
const keyOf = (owner: string, id: string, n: number) => `${PARTS}${owner}/${id}/${n}`;

export async function savePart(owner: string, id: string, n: number, body: Uint8Array): Promise<boolean> {
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n >= MAX_PARTS || !body.length || body.length > MAX_PART) return false;
  await r2Put(keyOf(owner, id, n), body, "application/octet-stream");
  return true;
}

export type Ref = { id: string; n: number; name: string; type: string };
export function refFrom(v: unknown): Ref | null {
  const { id, n, name, type } = (v ?? {}) as Record<string, unknown>;
  return typeof id === "string" && UUID.test(id) && typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= MAX_PARTS ? { id, n, name: String(name ?? "file").slice(0, 200), type: String(type ?? "") } : null;
}
/** The names of a file that comes in parts, from the form it was chosen in. */
export function partsIn(fd: FormData, field: string): Ref | null {
  const ref = fd.get(`${field}_parts`);
  if (typeof ref !== "string") return null;
  try { return refFrom(JSON.parse(ref)); } catch { return null; }
}
const each = (n: number) => Array.from({ length: n }, (_, i) => i);
/** null: a part is missing, or older than a day and already cleaned up. */
export const joinParts = async (owner: string, { id, n }: Ref) => { const parts = await Promise.all(each(n).map((i) => r2Get(keyOf(owner, id, i)))).catch(() => null); return parts && new Uint8Array(Buffer.concat(parts)); };
export const dropParts = (owner: string, { id, n }: Ref) => Promise.all(each(n).map((i) => r2Delete(keyOf(owner, id, i))));

/** The file chosen in this field, whether it came with the form or in parts. null = none was chosen. */
export async function fileFrom(fd: FormData, field: string, owner: string): Promise<File | null> {
  const f = fd.get(field);
  if (f instanceof File && f.size > 0) return f;
  const ref = partsIn(fd, field), bytes = ref && (await joinParts(owner, ref));
  return bytes ? new File([bytes], ref.name, { type: ref.type }) : null;
}

import { createHmac } from "node:crypto";
import {
  DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type R2 = { client: S3Client; bucket: string };
let cached: R2 | null | undefined;

/** Server-only. Returns null when R2 is not configured (callers show a clear message). */
function r2(): R2 | null {
  if (cached !== undefined) return cached;
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  const endpoint = R2_ENDPOINT || (R2_ACCOUNT_ID ? `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "");
  if (!endpoint || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return (cached = null);
  cached = {
    bucket: R2_BUCKET,
    client: new S3Client({
      region: "auto", endpoint, maxAttempts: 6, // R2 answers "internal error" now and then; the wait between tries grows
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    }),
  };
  return cached;
}

export class R2NotConfigured extends Error {
  constructor() { super("File storage (R2) is not set up yet. Add the R2 values to the environment."); }
}
const need = () => r2() ?? (() => { throw new R2NotConfigured(); })();

export const r2Configured = () => r2() !== null;

export async function r2Put(key: string, body: Uint8Array | Buffer, contentType: string) {
  const { client, bucket } = need();
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}

export async function r2Delete(key: string) {
  const { client, bucket } = need();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })); // idempotent: missing key is fine
}

export async function r2Get(key: string): Promise<Uint8Array> {
  const { client, bucket } = need();
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return res.Body!.transformToByteArray();
}

/** Short-lived signed GET. Callers MUST have done the role/plan check first. */
export async function r2SignedUrl(key: string, seconds = 300): Promise<string> {
  const { client, bucket } = need();
  return getSignedUrl(client, new GetObjectCommand({
    Bucket: bucket, Key: key, ResponseContentDisposition: "inline", ResponseCacheControl: "private, max-age=300",
  }), { expiresIn: seconds });
}

export type StoredFile = { url: string; name: string; key: string; size?: number };
/** A note's PDF for the reader: a short link, the name of this file version, and the key of its copy on the student's device
 *  (components/note-file.ts). The key opens nothing on the server. Check the plan first: without this answer the copy stays closed. */
export async function r2File(key: string, seconds: number): Promise<StoredFile> {
  const size = key.match(/-p(\d+)\.pdf$/);
  return { url: await r2SignedUrl(key, seconds), name: key.split("/").pop()!, key: createHmac("sha256", process.env.R2_SECRET_ACCESS_KEY!).update(`device copy of ${key}`).digest("base64"), ...(size && { size: Number(size[1]) }) };
}

export type Picture = { url: string; w?: number; h?: number };
/** A stored picture with its shown size, which is part of its name (lib/admin/images.ts). A question stays open for a long
 *  time (a mock, a review), so the address lasts two hours. The same rule holds: check the plan first. */
export async function r2Picture(key: string, seconds = 7200): Promise<Picture> {
  const size = key.match(/-(\d+)x(\d+)\.webp$/);
  return { url: await r2SignedUrl(key, seconds), ...(size && { w: Number(size[1]), h: Number(size[2]) }) };
}

/** Everything under a prefix that was stored before `before`. */
export async function r2OlderThan(prefix: string, before: Date): Promise<string[]> {
  const { client, bucket } = need();
  const res = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }));
  return (res.Contents ?? []).filter((o) => o.Key && o.LastModified && o.LastModified < before).map((o) => o.Key!);
}

/** Connection probe for Admin Home. */
export async function r2Ping(): Promise<"connected" | "not_set_up" | "error"> {
  const c = r2();
  if (!c) return "not_set_up";
  try { await c.client.send(new HeadBucketCommand({ Bucket: c.bucket })); return "connected"; }
  catch { return "error"; }
}

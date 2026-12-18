import {
  DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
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
      region: "auto", endpoint,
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

export async function r2Exists(key: string): Promise<boolean> {
  const { client, bucket } = need();
  try { await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key })); return true; }
  catch { return false; }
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

/** Connection probe for Admin Home. */
export async function r2Ping(): Promise<"connected" | "not_set_up" | "error"> {
  const c = r2();
  if (!c) return "not_set_up";
  try { await c.client.send(new HeadBucketCommand({ Bucket: c.bucket })); return "connected"; }
  catch { return "error"; }
}

/** Delete every object under a prefix (derived textbook-range files). Idempotent. */
export async function r2DeletePrefix(prefix: string) {
  const { client, bucket } = need();
  let token: string | undefined;
  do {
    const res = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
    for (const o of res.Contents ?? []) if (o.Key) await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: o.Key }));
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
}

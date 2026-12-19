// Raw R2 proof: private bucket, signed URLs expire, unsigned access refused. TEST object only.
import { S3Client, PutObjectCommand, HeadBucketCommand, HeadObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./live-env.mjs";
import { ok, done } from "./live-lib.mjs";
const endpoint = env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
const c = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
const B = env.R2_BUCKET, key = `test/raw-${Date.now()}.txt`;
try { await c.send(new HeadBucketCommand({ Bucket: B })); ok("HeadBucket (Admin Home status probe)", true); } catch (e) { ok("HeadBucket (Admin Home status probe)", false, e.name); }
await c.send(new PutObjectCommand({ Bucket: B, Key: key, Body: "TEST object", ContentType: "text/plain" }));
ok("put object", true);
const plain = await fetch(`${endpoint}/${B}/${key}`);
ok("unsigned URL refused", plain.status >= 400, plain.status);
const signed = await getSignedUrl(c, new GetObjectCommand({ Bucket: B, Key: key }), { expiresIn: 2 });
const r1 = await fetch(signed); ok("signed URL works", r1.status === 200 && (await r1.text()) === "TEST object", r1.status);
await new Promise((r) => setTimeout(r, 4000));
const r2 = await fetch(signed); ok("signed URL expired after 2s", r2.status === 403, r2.status);
const tampered = signed.replace(/X-Amz-Expires=\d+/, "X-Amz-Expires=99999");
ok("tampered expiry refused", (await fetch(tampered)).status === 403);
await c.send(new DeleteObjectCommand({ Bucket: B, Key: key }));
let gone = false; try { await c.send(new HeadObjectCommand({ Bucket: B, Key: key })); } catch { gone = true; }
ok("delete removes object", gone);
done();

import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { r2Put } from "@/lib/r2";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Compress/resize to what is actually displayed (max 1200px wide, WebP) and store privately in R2. */
export async function storeMcqImage(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error("The picture must be PNG, JPG, WebP or GIF.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The picture is too large (limit 8 MB).");
  const out = await sharp(Buffer.from(await file.arrayBuffer())).rotate()
    .resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const key = `mcq-images/${randomBytes(12).toString("hex")}.webp`;
  await r2Put(key, out, "image/webp");
  return key;
}

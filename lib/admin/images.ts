import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { r2Put } from "@/lib/r2";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Compress/resize to what is actually displayed (WebP) and store privately in R2 under `prefix/`. */
export async function storeImage(file: File, prefix: string, width = 1200): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error("The picture must be PNG, JPG, WebP or GIF.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The picture is too large (limit 8 MB).");
  let out: Buffer;
  try {
    out = await sharp(Buffer.from(await file.arrayBuffer())).rotate()
      .resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch { throw new Error("The picture could not be read. Please upload a PNG or JPG."); }
  const key = `${prefix}/${randomBytes(12).toString("hex")}.webp`;
  await r2Put(key, out, "image/webp");
  return key;
}

export const storeMcqImage = (file: File) => storeImage(file, "mcq-images", 1200);

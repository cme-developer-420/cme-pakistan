import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { r2Put } from "@/lib/r2";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Compress/resize to what is actually displayed (WebP) and store privately in R2 under `prefix/`. */
export async function storeImage(file: File, prefix: string, width = 1200): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error("The picture must be PNG, JPG, WebP or GIF.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The picture is too large (limit 8 MB).");
  return storePicture(Buffer.from(await file.arrayBuffer()), prefix, width);
}

/** The shown size is part of the name (…-1200x800.webp), so a page can keep the place free while the picture loads. */
export async function storePicture(bytes: Uint8Array, prefix: string, width = 1200): Promise<string> {
  let out;
  try {
    out = await sharp(bytes).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  } catch { throw new Error("The picture could not be read. Please upload a PNG or JPG."); }
  const key = `${prefix}/${randomBytes(12).toString("hex")}-${out.info.width}x${out.info.height}.webp`;
  await r2Put(key, out.data, "image/webp");
  return key;
}

export const MCQ_IMAGES = "mcq-images";
/** The two pictures of a question: the field of the form, and the column that holds the file. */
export const MCQ_PICTURES = [["image", "image_r2_key"], ["explanation_image", "explanation_image_r2_key"]] as const;

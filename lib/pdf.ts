import { extractText, getDocumentProxy } from "unpdf";
import { PDFDocument } from "pdf-lib";

export const MAX_PDF_BYTES = 40 * 1024 * 1024;

export type PdfInfo = { pageCount: number; text: string; pages: string[]; ok: boolean; error?: string };

/**
 * Direct text-layer extraction (NO OCR). A PDF whose pages carry (almost) no text is "failed":
 * the team must re-upload a text PDF.
 */
export async function readPdf(bytes: Uint8Array): Promise<PdfInfo> {
  if (bytes.length > MAX_PDF_BYTES) return { pageCount: 0, text: "", pages: [], ok: false, error: "File is too large (limit 40 MB)." };
  const magic = new TextDecoder().decode(bytes.slice(0, 5));
  if (magic !== "%PDF-") return { pageCount: 0, text: "", pages: [], ok: false, error: "This is not a PDF file." };
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const pages = (text as string[]).map((t) => t.replace(/\s+/g, " ").trim());
    const withText = pages.filter((p) => p.length >= 40).length;
    const ok = totalPages > 0 && withText / totalPages >= 0.25;
    return {
      pageCount: totalPages, pages, text: pages.join("\n\n"), ok,
      error: ok ? undefined : "This PDF has no usable text (it looks like pictures of pages). Please upload a text/document PDF.",
    };
  } catch {
    return { pageCount: 0, text: "", pages: [], ok: false, error: "The PDF could not be read. Please upload it again." };
  }
}

/** New PDF containing only pages [from..to] (1-based, inclusive). Used to serve textbook ranges. */
export async function slicePdf(bytes: Uint8Array, from: number, to: number): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const idx = Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
  return out.save();
}

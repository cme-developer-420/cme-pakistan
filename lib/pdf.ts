import { extractText, getDocumentProxy } from "unpdf";
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, type PDFObject } from "pdf-lib";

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

/**
 * The same PDF laid out for reading page by page: what page 1 needs comes first in the file, then page 2, and so on. Word and
 * Canva files often give every page one shared list of all pictures, so a reader must fetch the whole file before page 1; here
 * each page lists only what it uses. Pictures, fonts and words are copied byte for byte. null: this file is better left as it is.
 */
export async function byPage(bytes: Uint8Array, was: PdfInfo): Promise<Uint8Array | null> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false }), { context } = doc, all = context.enumerateIndirectObjects(), N = PDFName.of, pages = doc.getPages().map((p) => p.node);
    const namesIn = (o: PDFObject | undefined): PDFName[] => {
      const s = context.lookup(o); if (s instanceof PDFArray) return s.asArray().flatMap(namesIn); if (!s) return [];
      const text = Buffer.from(decodePDFRawStream(s as PDFRawStream).decode()).toString("latin1"); return [...new Set(text.match(/\/[^\0-\x20()<>[\]{}/%]+/g))].map((x) => N(x.slice(1)));
    };
    const loose: PDFName[] = []; // old files: a drawing without a list of its own uses the list of its page
    for (const [, o] of all) {
      if (o instanceof PDFDict && o.get(N("Subtype")) === N("Type3") && !o.has(N("Resources"))) for (const [, x] of o.lookupMaybe(N("CharProcs"), PDFDict)?.entries() ?? []) loose.push(...namesIn(x)); // letters that are drawings
      if (o instanceof PDFRawStream && o.dict.get(N("Subtype")) === N("Form") && !o.dict.has(N("Resources"))) loose.push(...namesIn(o));
    }
    const only = (list: PDFDict, names: Set<PDFName>) => { const out = context.obj({}) as PDFDict; for (const [kind, v] of list.entries()) { const d = context.lookup(v); if (!(d instanceof PDFDict)) { out.set(kind, v); continue; } const kept = context.obj({}) as PDFDict; for (const [k, x] of d.entries()) if (names.has(k)) kept.set(k, x); out.set(kind, kept); } return out; };
    const lists = [...pages.map((p) => ({ at: p as PDFDict, list: p.Resources(), names: namesIn(p.get(N("Contents"))) })), ...all.flatMap(([, o]) => (o instanceof PDFRawStream && o.dict.has(N("Resources")) ? [{ at: o.dict, list: o.dict.lookupMaybe(N("Resources"), PDFDict), names: namesIn(o) }] : []))];
    for (const { at, list, names } of lists) if (list) at.set(N("Resources"), only(list, new Set([...names, ...loose])));

    const order = new Set<PDFRef>(), { Root, Info, ID } = context.trailerInfo, own = new Set(pages.map((p) => context.getObjectRef(p))), tags = doc.catalog.get(N("StructTreeRoot"));
    /** Everything `from` leads to that `stop` does not hold back, in the order it is met. */
    const place = (from: (PDFObject | undefined)[], stop: (r: PDFRef, o: PDFObject | undefined) => boolean) => {
      const met = new Set<PDFRef>(), next = [...from];
      for (let i = 0; i < next.length; i++) {
        let o = next[i]; if (o instanceof PDFRef) { const r = o; if (met.has(r)) continue; met.add(r); o = context.lookup(r); if (!o || stop(r, o)) continue; order.add(r); }
        if (o instanceof PDFRawStream) o = o.dict; if (o instanceof PDFArray) next.push(...o.asArray()); else if (o instanceof PDFDict) for (const [k, v] of o.entries()) if (k !== N("Parent")) next.push(v);
      }
    };
    place([Root, Info], (r, o) => o instanceof PDFRawStream || r === tags); // the small things about the whole file: pages, contents, links
    for (const p of pages) place(p.entries().filter(([k]) => k !== N("Parent")).map(([, v]) => v), (r) => own.has(r) || r === tags);
    for (const [r] of all) order.add(r);

    const at = new Map<PDFRef, number>(), size = context.largestObjectNumber + 1, head = Buffer.from(`${context.header}\n`, "latin1"), trailer = context.obj({ Size: size, ...(Root && { Root }), ...(Info && { Info }), ...(ID && { ID }) }) as PDFDict;
    const open = (r: PDFRef) => `${r.objectNumber} ${r.generationNumber} obj\n`, CLOSE = "\nendobj\n", start = `xref\n0 ${size}\n`, list = [...order].map((r) => [r, context.lookup(r)!] as const);
    let end = head.length + start.length + size * 20 + "trailer\n".length + trailer.sizeInBytes() + 1; for (const [r, o] of list) { at.set(r, end); end += open(r).length + o.sizeInBytes() + CLOSE.length; }
    const part = 262_144, last = `startxref\n${head.length}\n%%EOF\n`, tail = " ".repeat((part - (end % part) + 1024) % part) + last, // a viewer reads the end first: blanks make its last part of 256 KB a tiny one
      out = Buffer.alloc(end + tail.length); let to = 0; const put = (s: string) => { to += out.write(s, to, "latin1"); };
    const line = new Map([...at].map(([r, x]) => [r.objectNumber, `${String(x).padStart(10, "0")} ${String(r.generationNumber).padStart(5, "0")} n \n`]));
    to += head.copy(out); put(start); for (let n = 0; n < size; n++) put(line.get(n) ?? "0000000000 65535 f \n"); put("trailer\n"); to += trailer.copyBytesInto(out, to); put("\n");
    for (const [r, o] of list) { put(open(r)); to += o.copyBytesInto(out, to); put(CLOSE); } put(tail);

    const now = await readPdf(out); // nothing is stored that does not say the same, page for page
    return to === out.length && now.pageCount === was.pageCount && now.pages.every((t, i) => t === was.pages[i]) ? out : null;
  } catch { return null; } // protected or damaged in a way only the viewer forgives
}

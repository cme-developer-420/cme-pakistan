import { strFromU8, unzipSync } from "fflate";

export type WordPicture = { bytes: Uint8Array; crop: [number, number, number, number] | null }; // crop: share cut off left, top, right, bottom
export type WordItem = { text: string } | { picture: WordPicture } | { problem: string };

const MAX_UNPACKED = 200 * 1024 * 1024;
const TAG = /<(\/?)([\w:]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|<[^>]*>/g;
const attr = (attrs: string, name: string) => attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']*)["']`))?.[1];
const plain = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[e] ?? (e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : m));

// 10⁶ and Ca²⁺ would change their meaning as 106 and Ca2+, so a raised character stays raised. Lowered ones (CO2) read the same.
const RAISED: Record<string, string> = Object.fromEntries([..."0123456789+-−–=()n"].map((c, i) => [c, "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾ⁿ"[i]]));
// Characters Word stores by their place in a symbol font: the Greek alphabet, common signs, and the arrows Word makes out of -->.
const SYMBOL: Record<string, string> = Object.fromEntries([
  ...[..."αβχδεφγηιϕκλμνοπθρστυϖωξψζ"].map((c, i) => [`symbol${(0x61 + i).toString(16)}`, c]), ...[..."ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ"].map((c, i) => [`symbol${(0x41 + i).toString(16)}`, c]),
  ...Object.entries({ a3: "≤", b3: "≥", a5: "∞", b0: "°", b1: "±", b4: "×", b8: "÷", b9: "≠", bb: "≈", ab: "↔", ac: "←", ad: "↑", ae: "→", af: "↓", b7: "•" }).map(([k, c]) => [`symbol${k}`, c]),
  ...Object.entries({ e0: "→", df: "←", e1: "↑", e2: "↓", e8: "→", f3: "↔", fc: "✓" }).map(([k, c]) => [`wingdings${k}`, c]),
]);

type Level = { fmt: string; text: string; start: number };
/** The number or letter Word shows in front of a list item. It is not in the text: typing "A. " makes Word start such a list. */
function numbering(xml: string) {
  const lists = new Map<string, Map<string, Level>>(), nums = new Map<string, { list: string; start: Map<string, number> }>(), count = new Map<string, number[]>(), begun = new Set<string>();
  for (const [, id, body] of xml.matchAll(/<w:abstractNum\s[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g))
    lists.set(id, new Map([...body.matchAll(/<w:lvl\s[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)].map(([, l, b]) => [l, { fmt: b.match(/<w:numFmt\s[^>]*w:val="(\w+)"/)?.[1] ?? "decimal", text: plain(b.match(/<w:lvlText\s[^>]*w:val="([^"]*)"/)?.[1] ?? ""), start: Number(b.match(/<w:start\s[^>]*w:val="(\d+)"/)?.[1] ?? 1) }])));
  for (const [, id, body] of xml.matchAll(/<w:num\s[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g))
    nums.set(id, { list: body.match(/<w:abstractNumId\s[^>]*w:val="(\d+)"/)?.[1] ?? "", start: new Map([...body.matchAll(/<w:lvlOverride\s[^>]*w:ilvl="(\d+)"[^>]*>\s*<w:startOverride\s[^>]*w:val="(\d+)"/g)].map(([, l, s]) => [l, Number(s)])) });
  const show = (n: number, fmt: string) => (/Letter/.test(fmt) ? ((c) => (fmt === "lowerLetter" ? c.toLowerCase() : c))(String.fromCharCode(65 + ((n - 1) % 26)).repeat(Math.ceil(n / 26))) : String(n));
  return (numId: string, lvl: string): string => {
    const num = nums.get(numId), levels = num && lists.get(num.list), level = levels?.get(lvl); if (!num || !level) return "";
    const at = Number(lvl), c = count.get(num.list) ?? [], first = !begun.has(`${numId}:${lvl}`), over = num.start.get(lvl); begun.add(`${numId}:${lvl}`);
    c[at] = first && over !== undefined ? over : c[at] === undefined ? level.start : c[at] + 1; c.length = at + 1; count.set(num.list, c); // deeper levels start again
    if (level.fmt === "bullet") return "• ";
    if (level.fmt === "none") return "";
    return `${level.text.replace(/%(\d)/g, (_, k) => show(c[Number(k) - 1] ?? 1, levels!.get(String(Number(k) - 1))?.fmt ?? "decimal"))} `;
  };
}

/** Reads a Word document into lines of text and the pictures between them, in the order they stand on the page. */
export function readDocx(file: Uint8Array): WordItem[] {
  if (file[0] === 0xd0 && file[1] === 0xcf) throw new Error("This is an old .doc file or it is protected with a password. In Word choose Save As, Word Document (.docx), without a password.");
  let zip: Record<string, Uint8Array>, size = 0;
  try {
    zip = unzipSync(file, { filter: (f) => { if (!/\.(xml|rels)$|\/media\//i.test(f.name)) return false; size += f.originalSize; if (size > MAX_UNPACKED) throw new Error(); return true; } });
  } catch { throw new Error(size > MAX_UNPACKED ? "The document is too large. Save each topic as its own document." : "This is not a Word document (.docx)."); }
  const text = (path: string) => (zip[path] ? strFromU8(zip[path]) : "");
  const rels = (path: string) => [...text(path).matchAll(/<Relationship\s([^>]*)>/g)].map(([, a]) => ({ id: attr(a, "Id") ?? "", type: attr(a, "Type") ?? "", to: plain(attr(a, "Target") ?? ""), outside: attr(a, "TargetMode") === "External" }));
  const main = rels("_rels/.rels").find((r) => /\/officeDocument$/.test(r.type))?.to.replace(/^\//, "") ?? "word/document.xml", dir = main.slice(0, main.lastIndexOf("/") + 1);
  if (!zip[main]) throw new Error("This is not a Word document (.docx).");
  const path = (to: string) => (to.startsWith("/") ? to.slice(1) : new URL(to, `http://x/${dir}`).pathname.slice(1));
  const links = rels(`${dir}_rels/${main.slice(dir.length)}.rels`), files = new Map(links.filter((r) => !r.outside).map((r) => [r.id, decodeURIComponent(path(r.to))]));
  const list = numbering(text(files.get(links.find((r) => /\/numbering$/.test(r.type))?.id ?? "") ?? ""));

  const out: WordItem[] = [];
  let line = "", held: WordItem[] = [], fresh = true, num = null as { id: string; lvl: string } | null, inText = false, raised = false, hidden = false;
  let skip: { tag: string; depth: number } | null = null, drawing: { blips: string[]; crop: WordPicture["crop"]; shape: boolean } | null = null;
  // A picture belongs to the line it stands in, wherever in the line Word anchored it, so it follows the text of that line.
  const flush = () => {
    let t = line.replace(/[\u200b\u200e\u200f\ufeff]/g, "").replace(/[\s\u00a0]+/g, " ").trim();
    if (fresh && num) { const mark = list(num.id, num.lvl); if (t && !/^(q\s*\d+\s*[.):]|question\s*\d|answer|explanation|why other|key point)/i.test(t)) t = mark + t; else if (/^[A-Z][.)] $/.test(mark)) t = (mark + t).trim(); }
    if (t) out.push({ text: t });
    out.push(...held); line = ""; held = []; fresh = false;
  };
  const picture = (id: string | undefined, crop: WordPicture["crop"]) => { const bytes = zip[files.get(id ?? "") ?? ""]; held.push(bytes ? { picture: { bytes, crop } } : { problem: "A picture is only linked, not inside the document. Copy it and paste it in again" }); };
  // Deleted text, text boxes, second copies for old Word versions, field codes and former formatting are not part of the page.
  const SKIP = new Set(["w:del", "w:moveFrom", "mc:Fallback", "w:txbxContent", "w:instrText", "w:rPrChange", "w:pPrChange", "m:oMath"]);

  for (const [, close, tag, attrs = "", self, chars] of text(main).matchAll(TAG)) {
    if (chars !== undefined) { if (inText && !skip && !hidden) line += raised ? [...plain(chars)].map((c) => RAISED[c] ?? c).join("") : plain(chars); continue; }
    if (!tag) continue;
    if (skip) { if (tag === skip.tag && !self) { skip.depth += close ? -1 : 1; if (!skip.depth) skip = null; } continue; }
    if (!close && SKIP.has(tag)) { if (tag === "m:oMath") held.push({ problem: "There is a Word equation. Type it as ordinary text or paste it as a picture" }); if (!self) skip = { tag, depth: 1 }; continue; }
    switch (tag) {
      case "w:p": if (close) { flush(); num = null; } else if (self) { num = null; } else { line = ""; held = []; fresh = true; num = null; } break;
      case "w:numId": if (!close) num = attr(attrs, "w:val") === "0" ? null : { id: attr(attrs, "w:val") ?? "", lvl: num?.lvl ?? "0" }; break;
      case "w:ilvl": if (!close) num = { id: num?.id ?? "", lvl: attr(attrs, "w:val") ?? "0" }; break;
      case "w:r": raised = false; hidden = false; break;
      case "w:vertAlign": raised = attr(attrs, "w:val") === "superscript"; break;
      case "w:vanish": hidden = !/^(0|false)$/.test(attr(attrs, "w:val") ?? ""); break;
      case "w:t": inText = !close && !self; break;
      case "w:tab": if (!close) line += " "; break;
      case "w:noBreakHyphen": line += "-"; break;
      case "w:br": case "w:cr": if (!close) flush(); break;
      case "w:sym": { if (close) break; const c = SYMBOL[`${(attr(attrs, "w:font") ?? "").toLowerCase().replace(/ .*/, "")}${(attr(attrs, "w:char") ?? "").toLowerCase().slice(-2)}`]; if (c) line += c; else held.push({ problem: "There is a special symbol that cannot be read. Type it again or paste it as a picture" }); break; }
      case "w:drawing":
        if (!close) drawing = { blips: [], crop: null, shape: false };
        else if (drawing) {
          if (drawing.blips.length === 1 && !drawing.shape) picture(drawing.blips[0], drawing.crop);
          else held.push({ problem: "There is a drawing made of shapes. Turn it into one picture first (take a screenshot of it and paste that)" });
          drawing = null;
        } break;
      case "a:blip": if (!close) drawing?.blips.push(attr(attrs, "r:embed") ?? ""); break;
      case "wps:wsp": case "wps:wspPr": case "c:chart": case "dgm:relIds": if (drawing) drawing.shape = true; break;
      case "a:srcRect": if (!close && drawing) { const c = ["l", "t", "r", "b"].map((k) => Math.max(0, Number(attr(attrs, k) ?? 0) / 100000)) as [number, number, number, number]; if (c.some(Boolean)) drawing.crop = c; } break;
      case "v:imagedata": if (!close) picture(attr(attrs, "r:id"), null); break;
    }
  }
  return out;
}

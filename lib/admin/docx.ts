import { strFromU8, unzipSync } from "fflate";
import type { Block, Run } from "@/lib/rich";

export type WordPicture = { bytes: Uint8Array; crop: [number, number, number, number] | null }; // crop: share cut off left, top, right, bottom
export type WordItem = { text: string; block: Block } | { picture: WordPicture } | { problem: string };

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

// ---- formatting ----
type Look = { b?: boolean; i?: boolean; u?: boolean; c?: string; sz?: number };
const on = (val: string | undefined) => !/^(0|false|none)$/.test(val ?? "");
/** One run property of Word, written into `to`. */
function look(to: Look, tag: string, attrs: string) {
  const val = attr(attrs, "w:val");
  if (tag === "w:b") to.b = on(val);
  else if (tag === "w:i") to.i = on(val);
  else if (tag === "w:u") to.u = on(val);
  else if (tag === "w:color") to.c = /^[0-9a-f]{6}$/i.test(val ?? "") ? `#${val!.toLowerCase()}` : "";
  else if (tag === "w:sz") to.sz = Number(val) || undefined;
}
type Style = { look: Look; base?: string; heading?: boolean; align?: string; num?: string; lvl?: string };
/** The named styles of the document: a heading gets its colour and weight from there, not from the line itself. */
function styles(xml: string) {
  const all = new Map<string, Style>(), val = (body: string, tag: string) => body.match(new RegExp(`<${tag}\\s[^>]*w:val="([^"]*)"`))?.[1];
  const looks = (body: string) => { const l: Look = {}; for (const [, tag, a] of body.matchAll(/<(w:(?:b|i|u|color|sz))(\s[^>]*?)?\/?>/g)) look(l, tag, a ?? ""); return l; };
  let usual = "";
  for (const [, head, body] of xml.matchAll(/<w:style\s([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    const id = attr(head, "w:styleId") ?? "", p = body.match(/<w:pPr>([\s\S]*?)<\/w:pPr>/)?.[1] ?? "";
    if (attr(head, "w:type") === "paragraph" && /^(1|true)$/.test(attr(head, "w:default") ?? "")) usual = id;
    all.set(id, { look: looks(body.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, "")), base: val(body, "w:basedOn"), align: val(p, "w:jc"), num: val(p, "w:numId"), lvl: val(p, "w:ilvl"), heading: /^(heading|title|subtitle)/i.test(val(body, "w:name") ?? "") || /<w:outlineLvl\s/.test(p) || undefined });
  }
  const chain = (id: string | undefined, seen = new Set<string>()): Style => {
    const s = id ? all.get(id) : undefined; if (!s || seen.has(id!)) return { look: {} };
    const up = chain(s.base, seen.add(id!));
    return { look: { ...up.look, ...s.look }, heading: s.heading ?? up.heading, align: s.align ?? up.align, num: s.num ?? up.num, lvl: s.lvl ?? up.lvl };
  };
  const base: Look = looks(xml.match(/<w:rPrDefault>([\s\S]*?)<\/w:rPrDefault>/)?.[1] ?? "");
  return { of: (id: string | undefined) => chain(id || usual), run: (id: string | undefined) => chain(id).look, base };
}

/** The same spacing rules as the plain line, keeping which run each character came from. */
function tidy(parts: { s: string; look: Look }[]): Run[] {
  const out: (Run & { sz?: number })[] = [];
  let space = false;
  for (const { s, look: l } of parts) {
    const run: Run & { sz?: number } = { s: "", ...(l.b && { b: 1 as const }), ...(l.i && { i: 1 as const }), ...(l.u && { u: 1 as const }), ...(l.c && { c: l.c }), ...(l.sz && { sz: l.sz }) };
    for (const ch of s.replace(/[\u200b\u200e\u200f\ufeff]/g, "")) {
      if (/[\s\u00a0]/.test(ch)) { space = !!(out.length || run.s); continue; }
      run.s += (space ? " " : "") + ch; space = false;
    }
    if (!run.s) continue;
    const last = out.at(-1);
    if (last && last.b === run.b && last.i === run.i && last.u === run.u && last.c === run.c && last.sz === run.sz) last.s += run.s;
    else out.push(run);
  }
  return out;
}

/** Sizes count against what most of the document is written in; black and white text is left to the website. */
function settle(items: WordItem[], usual: number) {
  const chars = new Map<number, number>(), blocks = items.flatMap((i) => ("block" in i ? [i.block] : []));
  for (const b of blocks) for (const r of b.r as (Run & { sz?: number })[]) chars.set(r.sz ?? usual, (chars.get(r.sz ?? usual) ?? 0) + r.s.length);
  const body = [...chars].sort((a, b) => b[1] - a[1])[0]?.[0] ?? usual;
  for (const b of blocks) for (const r of b.r as (Run & { sz?: number })[]) {
    const z = Math.round(Math.min(1.6, Math.max(0.85, (r.sz ?? usual) / body)) * 100) / 100;
    if (Math.abs(z - 1) >= 0.08) r.z = z;
    delete r.sz;
    if (r.c) { const rgb = [1, 3, 5].map((i) => parseInt(r.c!.slice(i, i + 2), 16)); if (Math.max(...rgb) < 0x33 || (Math.min(...rgb) > 0xe6 && !b.tb?.fill)) delete r.c; }
  }
}

type Level = { fmt: string; text: string; start: number };
/** The number or letter Word shows in front of a list item. It is not in the text: typing "A. " makes Word start such a list. */
function numbering(xml: string) {
  const lists = new Map<string, Map<string, Level>>(), nums = new Map<string, { list: string; start: Map<string, number> }>(), count = new Map<string, number[]>(), begun = new Set<string>();
  for (const [, id, body] of xml.matchAll(/<w:abstractNum\s[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g))
    lists.set(id, new Map([...body.matchAll(/<w:lvl\s[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)].map(([, l, b]) => [l, { fmt: b.match(/<w:numFmt\s[^>]*w:val="(\w+)"/)?.[1] ?? "decimal", text: plain(b.match(/<w:lvlText\s[^>]*w:val="([^"]*)"/)?.[1] ?? ""), start: Number(b.match(/<w:start\s[^>]*w:val="(\d+)"/)?.[1] ?? 1) }])));
  for (const [, id, body] of xml.matchAll(/<w:num\s[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g))
    nums.set(id, { list: body.match(/<w:abstractNumId\s[^>]*w:val="(\d+)"/)?.[1] ?? "", start: new Map([...body.matchAll(/<w:lvlOverride\s[^>]*w:ilvl="(\d+)"[^>]*>\s*<w:startOverride\s[^>]*w:val="(\d+)"/g)].map(([, l, s]) => [l, Number(s)])) });
  const show = (n: number, fmt: string) => (/Letter/.test(fmt) ? ((c) => (fmt === "lowerLetter" ? c.toLowerCase() : c))(String.fromCharCode(65 + ((n - 1) % 26)).repeat(Math.ceil(n / 26))) : String(n));
  return (numId: string, lvl: string): NonNullable<Block["li"]> | null => {
    const num = nums.get(numId), levels = num && lists.get(num.list), level = levels?.get(lvl); if (!num || !level) return null;
    const at = Number(lvl), c = count.get(num.list) ?? [], first = !begun.has(`${numId}:${lvl}`), over = num.start.get(lvl); begun.add(`${numId}:${lvl}`);
    c[at] = first && over !== undefined ? over : c[at] === undefined ? level.start : c[at] + 1; c.length = at + 1; count.set(num.list, c); // deeper levels start again
    if (level.fmt === "none") return null;
    const t = ({ lowerLetter: "a", upperLetter: "A", lowerRoman: "i", upperRoman: "I" } as const)[level.fmt as "lowerLetter"] ?? "1";
    if (level.fmt === "bullet") return { o: false, l: at, n: 0, t, m: "• " };
    return { o: true, l: at, n: c[at], t, m: `${level.text.replace(/%(\d)/g, (_, k) => show(c[Number(k) - 1] ?? 1, levels!.get(String(Number(k) - 1))?.fmt ?? "decimal"))} ` };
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

  const named = styles(text(files.get(links.find((r) => /\/styles$/.test(r.type))?.id ?? "") ?? ""));

  const out: WordItem[] = [];
  let line: { s: string; look: Look }[] = [], held: WordItem[] = [], fresh = true, num = null as { id: string; lvl: string } | null, inText = false, raised = false, hidden = false;
  let para: { style?: string; align?: string } = {}, run: { look: Look; style?: string } | null = null, inPara = false, inCell = false, shown: Look = {}, tables = 0;
  const open: { id: number; row: number; col: number; span: number; fill?: string }[] = []; // tables inside tables: the innermost one counts
  let skip: { tag: string; depth: number } | null = null, drawing: { blips: string[]; crop: WordPicture["crop"]; shape: boolean } | null = null;
  // A picture belongs to the line it stands in, wherever in the line Word anchored it, so it follows the text of that line.
  const flush = () => {
    const style = named.of(para.style), r = tidy(line), at = open.at(-1), align = para.align ?? style.align;
    let t = r.map((x) => x.s).join(""), li: Block["li"];
    const listed = num ?? (style.num && style.num !== "0" ? { id: style.num, lvl: style.lvl ?? "0" } : null);
    if (fresh && listed) {
      const item = list(listed.id, listed.lvl), mark = item?.m ?? "";
      if (item && t && !/^(q\s*\d+\s*[.):]|question\s*\d|answer|explanation|why other|key point)/i.test(t)) { t = mark + t; li = item; }
      else if (/^[A-Z][.)] $/.test(mark)) t = (mark + t).trim();
    }
    if (t) out.push({ text: t, block: { r: li || r.length ? r : [{ s: t }], ...(li && { li }), ...(style.heading && { h: 1 as const }), ...((align === "center" || align === "right") && { al: align }), ...(!fresh && { br: 1 as const }), ...(at && { tb: { id: at.id, row: at.row, col: at.col, span: at.span, ...(at.fill && { fill: at.fill }) } }) } });
    out.push(...held); line = []; held = []; fresh = false;
  };
  const picture = (id: string | undefined, crop: WordPicture["crop"]) => { const bytes = zip[files.get(id ?? "") ?? ""]; held.push(bytes ? { picture: { bytes, crop } } : { problem: "A picture is only linked, not inside the document. Copy it and paste it in again" }); };
  // Deleted text, text boxes, second copies for old Word versions, field codes and former formatting are not part of the page.
  const SKIP = new Set(["w:del", "w:moveFrom", "mc:Fallback", "w:txbxContent", "w:instrText", "w:rPrChange", "w:pPrChange", "m:oMath"]);

  for (const [, close, tag, attrs = "", self, chars] of text(main).matchAll(TAG)) {
    if (chars !== undefined) { if (inText && !skip && !hidden) line.push({ s: raised ? [...plain(chars)].map((c) => RAISED[c] ?? c).join("") : plain(chars), look: shown }); continue; }
    if (!tag) continue;
    if (skip) { if (tag === skip.tag && !self) { skip.depth += close ? -1 : 1; if (!skip.depth) skip = null; } continue; }
    if (!close && SKIP.has(tag)) { if (tag === "m:oMath") held.push({ problem: "There is a Word equation. Type it as ordinary text or paste it as a picture" }); if (!self) skip = { tag, depth: 1 }; continue; }
    switch (tag) {
      case "w:p": if (close) { flush(); num = null; } else if (self) { num = null; } else { line = []; held = []; fresh = true; num = null; para = {}; } break;
      case "w:pPr": inPara = !close && !self; break;
      case "w:pStyle": if (!close) para.style = attr(attrs, "w:val"); break;
      case "w:jc": if (!close && inPara) para.align = attr(attrs, "w:val"); break;
      case "w:rStyle": if (!close && run && !inPara) run.style = attr(attrs, "w:val"); break;
      case "w:b": case "w:i": case "w:u": case "w:color": case "w:sz": if (!close && run && !inPara) look(run.look, tag, attrs); break;
      case "w:tbl": if (close) open.pop(); else if (!self) open.push({ id: ++tables, row: -1, col: 0, span: 1 }); break;
      case "w:tr": { const t = open.at(-1); if (t && !close) { t.row++; t.col = 0; } break; }
      case "w:tc": { const t = open.at(-1); if (!t) break; if (close) t.col += t.span; else { t.span = 1; t.fill = undefined; } break; }
      case "w:tcPr": inCell = !close && !self; break;
      case "w:gridSpan": { const t = open.at(-1); if (t && !close) t.span = Number(attr(attrs, "w:val")) || 1; break; }
      case "w:shd": { const t = open.at(-1), fill = attr(attrs, "w:fill") ?? ""; if (t && inCell && /^[0-9a-f]{6}$/i.test(fill) && !/^ffffff$/i.test(fill)) t.fill = `#${fill.toLowerCase()}`; break; }
      case "w:numId": if (!close) num = attr(attrs, "w:val") === "0" ? null : { id: attr(attrs, "w:val") ?? "", lvl: num?.lvl ?? "0" }; break;
      case "w:ilvl": if (!close) num = { id: num?.id ?? "", lvl: attr(attrs, "w:val") ?? "0" }; break;
      case "w:r": raised = false; hidden = false; run = close || self ? null : { look: {} }; break;
      case "w:vertAlign": raised = attr(attrs, "w:val") === "superscript"; break;
      case "w:vanish": hidden = !/^(0|false)$/.test(attr(attrs, "w:val") ?? ""); break;
      case "w:t": inText = !close && !self; if (inText) shown = { ...named.base, ...named.of(para.style).look, ...named.run(run?.style), ...run?.look }; break;
      case "w:tab": if (!close) line.push({ s: " ", look: {} }); break;
      case "w:noBreakHyphen": line.push({ s: "-", look: shown }); break;
      case "w:br": case "w:cr": if (!close) flush(); break;
      case "w:sym": { if (close) break; const c = SYMBOL[`${(attr(attrs, "w:font") ?? "").toLowerCase().replace(/ .*/, "")}${(attr(attrs, "w:char") ?? "").toLowerCase().slice(-2)}`]; if (c) line.push({ s: c, look: shown }); else held.push({ problem: "There is a special symbol that cannot be read. Type it again or paste it as a picture" }); break; }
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
  settle(out, named.base.sz ?? 20);
  return out;
}

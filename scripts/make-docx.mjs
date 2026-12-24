// A small Word document for tests: lines of text, and pictures as { png: Buffer }. `xml` puts raw Word XML in its place.
import { strToU8, zipSync } from "fflate";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006/relationships", HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export const drawing = (id, crop = "") => `<w:drawing><wp:inline><wp:extent cx="2880000" cy="1440000"/><wp:docPr id="1" name="p"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/>${crop}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;

export function makeDocx(lines, numbering = "") {
  const media = {}, rels = numbering ? [`<Relationship Id="rNum" Type="${R}/numbering" Target="numbering.xml"/>`] : [];
  const picture = (png) => { const n = Object.keys(media).length + 1; media[`word/media/image${n}.png`] = new Uint8Array(png); rels.push(`<Relationship Id="rImg${n}" Type="${R}/image" Target="media/image${n}.png"/>`); return `rImg${n}`; };
  const body = lines.map((l) => (typeof l === "string" ? `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>` : l.png ? `<w:p>${l.text ? `<w:r><w:t>${esc(l.text)}</w:t></w:r>` : ""}<w:r>${drawing(picture(l.png), l.crop)}</w:r></w:p>` : l.xml)).join("");
  return Buffer.from(zipSync({
    "[Content_Types].xml": strToU8(`${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    "_rels/.rels": strToU8(`${HEAD}<Relationships xmlns="${P}"><Relationship Id="r1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`${HEAD}<Relationships xmlns="${P}">${rels.join("")}</Relationships>`),
    "word/document.xml": strToU8(`${HEAD}<w:document ${W}><w:body>${body}</w:body></w:document>`),
    ...(numbering && { "word/numbering.xml": strToU8(`${HEAD}<w:numbering ${W}>${numbering}</w:numbering>`) }), ...media,
  }));
}
/** One question in the format of the template. */
export const question = (n, stem, { answer = "B", picture, diagram, options = ["one", "two", "three", "four"], why = { A: "why not A", C: "why not C", D: "why not D" }, explanation = "why B is right", key = "the key point" } = {}) => [
  `Q${n}. ${stem}`, ...(picture ? [{ png: picture }] : []), ...options.map((o, i) => `${"ABCDE"[i]}. ${o}`), ...(answer ? [`Answer: ${answer}`] : []), ...(explanation ? [`Explanation: ${explanation}`] : []), ...(diagram ? [{ png: diagram }] : []),
  "Why others are wrong:", ...Object.entries(why).map(([l, t]) => `${l}: ${t}`), ...(key ? [`Key point: ${key}`] : [])];

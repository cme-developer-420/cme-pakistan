import type { WordItem, WordPicture } from "@/lib/admin/docx";
import { worth, type Block, type Formatted } from "@/lib/rich";

export type WordOption = { label: string; text: string; explanation: string; is_correct: boolean };
/** One question of a Word document. With `problems` it is not imported. */
export type WordMcq = { name: string; stem: string; stemPicture: WordPicture | null; options: WordOption[]; correct: string; picture: WordPicture | null; keyPoint: string; formatted: Formatted; problems: string[] };

type Part = "stem" | "options" | "answer" | "explanation" | "why" | "key";
const ORDER: Part[] = ["stem", "options", "answer", "explanation", "why", "key"];
const START = /^q(?:uestion)?\.?\s*(\d{1,4})\s*[.):]\s*(.*)$/i, LOOSE = /^q(?:uestion)?\.?\s*(\d{1,4})\b\s*[–-]?\s*(.*)$/i, OPTION = /^([A-E])\s*[.)]\s*(.*)$/i, WHY_ONE = /^([A-E])\s*[:.)]\s*(.*)$/i;
const LABEL: [Part, RegExp][] = [["answer", /^(?:correct\s+)?answer\s*[:.–-]\s*(.*)$/i], ["explanation", /^explanation\s*[:.–-]\s*(.*)$/i], ["why", /^why\s+(?:the\s+)?others?(?:\s+options?)?\s+(?:are|is)\s+wrong\s*[:.–-]?\s*(.*)$/i], ["key", /^key\s*points?\s*[:.–-]\s*(.*)$/i]];

type Line = { t: string; b: Block };
/** The line without the label in front of it ("Explanation:", "B."); `rest` is its end. */
function cut(line: string, block: Block, rest: string): Line {
  if (rest === line) return { t: line, b: block };
  const { li, ...b } = block;
  let drop = Math.max(0, line.length - rest.length - (li?.m.length ?? 0));
  return { t: rest, b: { ...b, r: b.r.flatMap((r) => { const s = r.s.slice(drop); drop = Math.max(0, drop - r.s.length); return s ? [{ ...r, s }] : []; }) } };
}
const joined = (lines: Line[] = []) => lines.map((l) => l.t).join("\n");
const look = (lines: Line[] = []) => { const b = lines.map((l) => l.b); return worth(b) ? b : undefined; };

const MIXED = "The parts are not in the order of the template, or the next question does not start with its number (Q2.)";

/** The questions of one document, in the format of the template. Everything before Q1 is ignored. */
export function parseMcqs(items: WordItem[]): WordMcq[] {
  type Raw = { name: string; text: Record<Exclude<Part, "options" | "why">, Line[]>; options: Map<string, Line[]>; why: Map<string, Line[]>; pics: { part: Part; pic: WordPicture }[]; problems: string[] };
  const out: Raw[] = []; let q: Raw | undefined, part: Part = "stem", letter = "";
  const add = (map: Map<string, Line[]>, l: string, x: Line) => map.set(l, [...(map.get(l) ?? []), ...(x.t ? [x] : [])]);
  for (const item of items) {
    if (!("text" in item)) {
      if (q && "problem" in item) { if (!q.problems.includes(item.problem)) q.problems.push(item.problem); }
      else if (q && "picture" in item) q.pics.push({ part, pic: item.picture });
      continue;
    }
    const line = item.text, rest = (t: string) => cut(line, item.block, t), start = line.match(START) ?? (!q || part === "why" || part === "key" ? line.match(LOOSE) : null);
    if (start) { out.push((q = { name: `Q${start[1]}`, text: { stem: start[2] ? [rest(start[2])] : [], answer: [], explanation: [], key: [] }, options: new Map(), why: new Map(), pics: [], problems: [] })); part = "stem"; letter = ""; continue; }
    if (!q) continue;
    // Parts only move forward: "Answer:" inside an explanation is text. After the explanations it means that something is out of place.
    const label = LABEL.map(([p, re]) => [p, line.match(re)] as const).find(([, m]) => m), forward = !!label && ORDER.indexOf(label[0]) > ORDER.indexOf(part);
    if (label && !forward && (part === "why" || part === "key") && !q.problems.includes(MIXED)) q.problems.push(MIXED);
    if (label && forward) { part = label[0]; letter = ""; const after = label[1]![1]; if (after && part !== "why") q.text[part as "answer"].push(rest(after)); continue; }
    if (part === "stem" || part === "options") {
      const o = line.match(OPTION), l = o?.[1].toUpperCase();
      if (o && l && !q.options.has(l) && (part === "options" || l === "A")) { part = "options"; letter = l; add(q.options, l, rest(o[2])); continue; }
      if (part === "options") { add(q.options, letter, rest(line)); continue; }
    }
    if (part === "why") {
      const w = line.match(WHY_ONE), l = w?.[1].toUpperCase();
      if (w && l && q.options.has(l) && !q.why.has(l)) { letter = l; add(q.why, l, rest(w[2])); continue; }
      if (letter) add(q.why, letter, rest(line));
      continue;
    }
    q.text[part as "stem"].push(rest(line));
  }

  return out.map((r) => {
    const { problems } = r, stem = joined(r.text.stem), explanation = joined(r.text.explanation), keyPoint = r.text.key.map((l) => l.t).join(" "), said = r.text.answer.map((l) => l.t).join(" ").trim(), many = /^\W*[A-E]\W*(?:\s|,|&|\/|and|or)\s*[A-E]\W*$/i.test(said), correct = many ? "" : said.match(/^\(?([A-E])(?![a-z0-9])/i)?.[1].toUpperCase() ?? "";
    if (!r.options.get("E")?.length) r.options.delete("E"); // an empty list line
    const labels = [...r.options.keys()], empty = ["A", "B", "C", "D"].filter((l) => !r.options.get(l)?.length);
    if (!stem) problems.push("The question text is missing");
    if (empty.length) problems.push(empty.length === 4 ? "The options A to D are missing" : `Option ${empty.join(", ")} is missing`);
    else if (labels.join("") !== "ABCDE".slice(0, labels.length)) problems.push("The options are not in the order A, B, C, D");
    if (!said) problems.push("The answer is missing");
    else if (!correct) problems.push(`The answer must be one letter, for example “Answer: B”. It says “${said.slice(0, 40)}”`);
    else if (!r.options.has(correct) && !empty.includes(correct)) problems.push(`The answer is ${correct}, but there is no option ${correct}`);
    if (!explanation) problems.push("The explanation is missing");
    if (correct && r.why.get(correct)?.length) problems.push(`${correct} is the answer, but it is also explained under “Why others are wrong”`);
    const unexplained = labels.filter((l) => l !== correct && !r.why.get(l)?.length);
    if (correct && unexplained.length) problems.push(`Why ${unexplained.join(", ")} ${unexplained.length > 1 ? "are" : "is"} wrong is missing`);
    const pics = (p: Part) => r.pics.filter((x) => x.part === p).map((x) => x.pic), inStem = pics("stem"), inWhy = pics("explanation");
    if (inStem.length > 1) problems.push("The question has more than one picture. Join them into one");
    if (inWhy.length > 1) problems.push("The explanation has more than one picture. Join them into one");
    if (inStem.length + inWhy.length < r.pics.length) problems.push("A picture stands outside the question and the explanation. Put it above option A or inside the explanation");
    const formatted: Formatted = { stem: look(r.text.stem), key: look(r.text.key), o: Object.fromEntries(labels.map((l) => [l, { text: look(r.options.get(l)), why: look(l === correct ? r.text.explanation : r.why.get(l)) }])) };
    return { formatted, name: r.name, stem, stemPicture: inStem[0] ?? null, picture: inWhy[0] ?? null, correct, keyPoint, problems, options: labels.map((l) => ({ label: l, text: joined(r.options.get(l)), explanation: l === correct ? explanation : joined(r.why.get(l)), is_correct: l === correct })) };
  });
}

import type { WordItem, WordPicture } from "@/lib/admin/docx";

export type WordOption = { label: string; text: string; explanation: string; is_correct: boolean };
/** One question of a Word document. With `problems` it is not imported. */
export type WordMcq = { name: string; stem: string; stemPicture: WordPicture | null; options: WordOption[]; correct: string; picture: WordPicture | null; keyPoint: string; problems: string[] };

type Part = "stem" | "options" | "answer" | "explanation" | "why" | "key";
const ORDER: Part[] = ["stem", "options", "answer", "explanation", "why", "key"];
const START = /^q(?:uestion)?\.?\s*(\d{1,4})\s*[.):]\s*(.*)$/i, LOOSE = /^q(?:uestion)?\.?\s*(\d{1,4})\b\s*[–-]?\s*(.*)$/i, OPTION = /^([A-E])\s*[.)]\s*(.*)$/i, WHY_ONE = /^([A-E])\s*[:.)]\s*(.*)$/i;
const LABEL: [Part, RegExp][] = [["answer", /^(?:correct\s+)?answer\s*[:.–-]\s*(.*)$/i], ["explanation", /^explanation\s*[:.–-]\s*(.*)$/i], ["why", /^why\s+(?:the\s+)?others?(?:\s+options?)?\s+(?:are|is)\s+wrong\s*[:.–-]?\s*(.*)$/i], ["key", /^key\s*points?\s*[:.–-]\s*(.*)$/i]];

const MIXED = "The parts are not in the order of the template, or the next question does not start with its number (Q2.)";

/** The questions of one document, in the format of the template. Everything before Q1 is ignored. */
export function parseMcqs(items: WordItem[]): WordMcq[] {
  type Raw = { name: string; text: Record<Exclude<Part, "options" | "why">, string[]>; options: Map<string, string[]>; why: Map<string, string[]>; pics: { part: Part; pic: WordPicture }[]; problems: string[] };
  const out: Raw[] = []; let q: Raw | undefined, part: Part = "stem", letter = "";
  const add = (map: Map<string, string[]>, l: string, t: string) => map.set(l, [...(map.get(l) ?? []), ...(t ? [t] : [])]);
  for (const item of items) {
    if (!("text" in item)) {
      if (q && "problem" in item) { if (!q.problems.includes(item.problem)) q.problems.push(item.problem); }
      else if (q && "picture" in item) q.pics.push({ part, pic: item.picture });
      continue;
    }
    const line = item.text, start = line.match(START) ?? (!q || part === "why" || part === "key" ? line.match(LOOSE) : null);
    if (start) { out.push((q = { name: `Q${start[1]}`, text: { stem: start[2] ? [start[2]] : [], answer: [], explanation: [], key: [] }, options: new Map(), why: new Map(), pics: [], problems: [] })); part = "stem"; letter = ""; continue; }
    if (!q) continue;
    // Parts only move forward: "Answer:" inside an explanation is text. After the explanations it means that something is out of place.
    const label = LABEL.map(([p, re]) => [p, line.match(re)] as const).find(([, m]) => m), forward = !!label && ORDER.indexOf(label[0]) > ORDER.indexOf(part);
    if (label && !forward && (part === "why" || part === "key") && !q.problems.includes(MIXED)) q.problems.push(MIXED);
    if (label && forward) { part = label[0]; letter = ""; const rest = label[1]![1]; if (rest && part !== "why") q.text[part as "answer"].push(rest); continue; }
    if (part === "stem" || part === "options") {
      const o = line.match(OPTION), l = o?.[1].toUpperCase();
      if (o && l && !q.options.has(l) && (part === "options" || l === "A")) { part = "options"; letter = l; add(q.options, l, o[2]); continue; }
      if (part === "options") { add(q.options, letter, line); continue; }
    }
    if (part === "why") {
      const w = line.match(WHY_ONE), l = w?.[1].toUpperCase();
      if (w && l && q.options.has(l) && !q.why.has(l)) { letter = l; add(q.why, l, w[2]); continue; }
      if (letter) add(q.why, letter, line);
      continue;
    }
    q.text[part as "stem"].push(line);
  }

  return out.map((r) => {
    const { problems } = r, stem = r.text.stem.join("\n"), explanation = r.text.explanation.join("\n"), keyPoint = r.text.key.join(" "), said = r.text.answer.join(" ").trim(), many = /^\W*[A-E]\W*(?:\s|,|&|\/|and|or)\s*[A-E]\W*$/i.test(said), correct = many ? "" : said.match(/^\(?([A-E])(?![a-z0-9])/i)?.[1].toUpperCase() ?? "";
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
    if (keyPoint.length > 500) problems.push("The key point is longer than 500 characters");
    const pics = (p: Part) => r.pics.filter((x) => x.part === p).map((x) => x.pic), inStem = pics("stem"), inWhy = pics("explanation");
    if (inStem.length > 1) problems.push("The question has more than one picture. Join them into one");
    if (inWhy.length > 1) problems.push("The explanation has more than one picture. Join them into one");
    if (inStem.length + inWhy.length < r.pics.length) problems.push("A picture stands outside the question and the explanation. Put it above option A or inside the explanation");
    return { name: r.name, stem, stemPicture: inStem[0] ?? null, picture: inWhy[0] ?? null, correct, keyPoint, problems, options: labels.map((l) => ({ label: l, text: (r.options.get(l) ?? []).join("\n"), explanation: l === correct ? explanation : (r.why.get(l) ?? []).join("\n"), is_correct: l === correct })) };
  });
}

// Formatting carried over from a Word document: paragraphs, runs, lists and table cells. It is data, never HTML: the
// screen builds its own elements from it (components/Rich.tsx), so nothing from the file can run or load.

export type Run = { s: string; b?: 1; i?: 1; u?: 1; c?: string; z?: number }; // c: "#rrggbb", z: size against the body text
export type Block = {
  r: Run[];
  h?: 1; // a heading
  al?: "center" | "right";
  br?: 1; // goes on from the line above (Shift+Enter in Word)
  li?: { o: boolean; l: number; n: number; t: "1" | "a" | "A" | "i" | "I"; m: string }; // m: the mark Word shows, part of the plain text
  tb?: { id: number; row: number; col: number; span: number; fill?: string };
};
/** The formatted parts of one question, beside its plain text. `o` is by option label. */
export type Formatted = { stem?: Block[]; key?: Block[]; o?: Record<string, { text?: Block[]; why?: Block[] }> };

const flat = (s: string) => s.replace(/[\s ]+/g, " ").trim();
export const lineOf = (b: Block) => (b.li?.m ?? "") + b.r.map((r) => r.s).join("");

/**
 * The formatting, only while it still says what the plain text says. Someone who edits the text in the admin panel
 * changes the plain text; from then on that part shows as typed.
 */
export const still = (blocks: Block[] | undefined, plain: string): Block[] | undefined =>
  blocks?.length && flat(blocks.map(lineOf).join(" ")) === flat(plain) ? blocks : undefined;

/** The parts a student may see before answering: the question and the options. */
export const asked = (f: Formatted | null | undefined, stem: string, options: { label: string; text: string }[]) => ({
  stem: still(f?.stem, stem), options: new Map(options.map((o) => [o.label, still(f?.o?.[o.label]?.text, o.text)])),
});
/** The parts that belong to the answer. `explanations` is by the id the screen knows the option by. */
export function answered(f: Formatted | null | undefined, keyPoint: string | null | undefined, options: { id: string; label: string; explanation: string | null }[]) {
  const why: Record<string, Block[]> = {};
  for (const o of options) { const x = still(f?.o?.[o.label]?.why, o.explanation ?? ""); if (x) why[o.id] = x; }
  return { why, key: still(f?.key, keyPoint ?? "") };
}

/** Worth keeping: anything that plain text with line breaks would not show. */
export const worth = (blocks: Block[]) => blocks.length > 1 || blocks.some((b) => b.h || b.al || b.li || b.tb || b.r.some((r) => r.b || r.i || r.u || r.c || r.z));

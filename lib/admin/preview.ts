import { r2Configured, r2Picture, type Picture } from "@/lib/r2";
import { answered, asked, type Block, type Formatted } from "@/lib/rich";
import type { Key, QOption } from "@/lib/student/quiz";

export type Shown = { stem: string; rich?: Block[]; image?: Picture; options: QOption[]; answer: Key };
type Row = { stem: string; key_point?: string | null; image_r2_key?: string | null; explanation_image_r2_key?: string | null; formatted?: Formatted | null };
type Opt = { label: string; text: string; explanation: string | null; is_correct: boolean };

/** A question the way a student sees it after answering. For the team only: it holds the answer. */
export async function mcqPreview(m: Row, options: Opt[]): Promise<Shown> {
  const pic = async (key?: string | null) => (key && r2Configured() ? r2Picture(key, 600) : undefined), list = [...options].sort((a, b) => a.label.localeCompare(b.label));
  const look = asked(m.formatted, m.stem, list);
  return {
    stem: m.stem, rich: look.stem, image: await pic(m.image_r2_key), options: list.map((o) => ({ id: o.label, label: o.label, text: o.text, rich: look.options.get(o.label) })),
    answer: { correctId: list.find((o) => o.is_correct)?.label ?? "", explanations: Object.fromEntries(list.map((o) => [o.label, o.explanation ?? ""])), image: await pic(m.explanation_image_r2_key), keyPoint: m.key_point ?? undefined, rich: answered(m.formatted, m.key_point, list.map((o) => ({ ...o, id: o.label }))) },
  };
}

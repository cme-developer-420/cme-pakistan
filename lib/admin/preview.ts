import { r2Configured, r2Picture, type Picture } from "@/lib/r2";
import type { Key, QOption } from "@/lib/student/quiz";

export type Shown = { stem: string; image?: Picture; options: QOption[]; answer: Key };
type Row = { stem: string; key_point?: string | null; image_r2_key?: string | null; explanation_image_r2_key?: string | null };
type Opt = { label: string; text: string; explanation: string | null; is_correct: boolean };

/** A question the way a student sees it after answering. For the team only: it holds the answer. */
export async function mcqPreview(m: Row, options: Opt[]): Promise<Shown> {
  const pic = async (key?: string | null) => (key && r2Configured() ? r2Picture(key, 600) : undefined), list = [...options].sort((a, b) => a.label.localeCompare(b.label));
  return {
    stem: m.stem, image: await pic(m.image_r2_key), options: list.map((o) => ({ id: o.label, label: o.label, text: o.text })),
    answer: { correctId: list.find((o) => o.is_correct)?.label ?? "", explanations: Object.fromEntries(list.map((o) => [o.label, o.explanation ?? ""])), image: await pic(m.explanation_image_r2_key), keyPoint: m.key_point ?? undefined },
  };
}

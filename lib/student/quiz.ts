import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2Picture, type Picture } from "@/lib/r2";

export type QOption = { id: string; label: string; text: string };
export type QItem = { id: string; publicId: string; topicId: string; stem: string; options: QOption[]; image?: Picture };
export type AnswerState = { o?: string; c?: number; s?: number; a?: 0 | 1; f?: 0 | 1 };
/** What a student sees only after answering: the right option, why each option is right or wrong, the diagram and the key point. */
export type Key = { correctId: string; explanations: Record<string, string>; image?: Picture; keyPoint?: string };

/** Questions the signed-in student may read (RLS), in the given order. Never includes correctness. */
export async function loadQuestions(ids: string[]): Promise<QItem[]> {
  if (!ids.length) return [];
  const sb = await createClient();
  const [{ data: qs }, { data: opts }] = await Promise.all([
    sb.from("mcqs").select("id,public_id,topic_id,stem,has_image").in("id", ids),
    sb.from("mcq_options").select("id,mcq_id,label,text,position").in("mcq_id", ids),
  ]);
  const imgKeys = (qs ?? []).filter((q) => q.has_image).map((q) => q.id);
  const pics = new Map<string, Picture>();
  if (imgKeys.length && r2Configured()) {
    const { data: keys } = await createAdminClient().from("mcqs").select("id,image_r2_key").in("id", imgKeys); // ids already RLS-approved above
    for (const k of keys ?? []) if (k.image_r2_key) pics.set(k.id, await r2Picture(k.image_r2_key));
  }
  const byId = new Map((qs ?? []).map((q) => [q.id, q]));
  return ids.filter((id) => byId.has(id)).map((id) => {
    const q = byId.get(id)!;
    return {
      id, publicId: q.public_id ?? "", topicId: q.topic_id, stem: q.stem, image: pics.get(id),
      options: (opts ?? []).filter((o) => o.mcq_id === id).sort((a, b) => a.position - b.position).map((o) => ({ id: o.id, label: o.label, text: o.text })),
    };
  });
}

/** Answer keys: SERVER ONLY, call only for questions the student has already submitted/finished. */
export async function loadKeys(mcqIds: string[]): Promise<Record<string, Key>> {
  if (!mcqIds.length) return {};
  const db = createAdminClient(), out: Record<string, Key> = {};
  const [{ data }, { data: more }] = await Promise.all([
    db.from("mcq_options").select("mcq_id,id,is_correct,explanation").in("mcq_id", mcqIds),
    db.from("mcqs").select("id,key_point,explanation_image_r2_key").in("id", mcqIds).or("key_point.not.is.null,explanation_image_r2_key.not.is.null"),
  ]);
  for (const o of data ?? []) {
    const k = (out[o.mcq_id] ??= { correctId: "", explanations: {} });
    if (o.is_correct) k.correctId = o.id;
    k.explanations[o.id] = o.explanation ?? "";
  }
  for (const m of more ?? []) if (out[m.id]) {
    if (m.key_point) out[m.id].keyPoint = m.key_point;
    if (m.explanation_image_r2_key && r2Configured()) out[m.id].image = await r2Picture(m.explanation_image_r2_key);
  }
  return out;
}

/** May this student currently read this MCQ? (RLS decides: plan, free preview, published.) */
export async function canRead(mcqId: string): Promise<boolean> {
  const sb = await createClient();
  const { data } = await sb.from("mcqs").select("id").eq("id", mcqId).maybeSingle();
  return !!data;
}

export const clampSeconds = (n: unknown) => Math.max(0, Math.min(3600, Math.round(Number(n) || 0)));
export const clampConf = (n: unknown): number | null => { const v = Number(n); return v >= 1 && v <= 3 ? Math.round(v) : null; };

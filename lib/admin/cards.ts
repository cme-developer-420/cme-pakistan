import { topicOptions } from "@/lib/admin/hierarchy";
import { createAdminClient } from "@/lib/supabase/admin";
import { NOTE_KIND, type NoteKind } from "@/lib/student/catalog";

export const CARD_KINDS = { qa: "Question and answer", cloze: "Fill the blank", image: "Name the label on a picture", compare: "Comparison" } as const;
export type CardKind = keyof typeof CARD_KINDS;
export type Source = { topic_id: string; note_id: string | null; mcq_id: string | null };

/** Every note, for the optional link from a card to where it comes from. */
export async function sourceOptions(): Promise<{ value: string; label: string }[]> {
  const [topics, { data: notes }] = await Promise.all([topicOptions(), createAdminClient().from("notes").select("id, title, kind, topic_id").neq("status", "removed").limit(5000)]);
  const name = new Map(topics.map((t) => [t.id, t.label]));
  return (notes ?? []).map((n) => ({ value: `note:${n.id}`, label: `${name.get(n.topic_id) ?? "Topic"}: ${n.title} (${NOTE_KIND[n.kind as NoteKind]})` })).sort((a, b) => a.label.localeCompare(b.label));
}

/** The topic of a card, and the notes or the question it is linked to when the author chose one. The link must be of the same topic. */
export async function findSource(topic: string, option: string, mcq: string): Promise<Source | string> {
  const db = createAdminClient(), none = { note_id: null, mcq_id: null }, uuid = /^[0-9a-f-]{36}$/, other = "belongs to another topic. Choose that topic, or leave the link empty.";
  if (!uuid.test(topic) || !(await db.from("topics").select("id").eq("id", topic).maybeSingle()).data) return "Choose the topic of this card.";
  if (mcq && option) return "Link the card to the notes or to a question, not to both.";
  if (mcq) {
    const { data } = await db.from("mcqs").select("id, topic_id").eq("public_id", mcq.toUpperCase()).neq("status", "removed").maybeSingle();
    if (!data) return `There is no question with the ID ${mcq.slice(0, 20)}.`;
    return data.topic_id === topic ? { ...none, topic_id: topic, mcq_id: data.id } : `${mcq.toUpperCase()} ${other}`;
  }
  if (!option) return { ...none, topic_id: topic };
  const id = option.replace(/^note:/, ""), { data } = uuid.test(id) ? await db.from("notes").select("id, topic_id").eq("id", id).neq("status", "removed").maybeSingle() : { data: null };
  if (!data) return "These notes do not exist any more.";
  return data.topic_id === topic ? { ...none, topic_id: topic, note_id: data.id } : `The chosen note ${other}`;
}

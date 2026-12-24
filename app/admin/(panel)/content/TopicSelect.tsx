import type { TopicOption } from "@/lib/admin/hierarchy";

/** The one topic something belongs to, grouped the way the curriculum is. */
export function TopicSelect({ topics, value }: { topics: TopicOption[]; value?: string }) {
  const groups = [...new Set(topics.map((t) => t.group))];
  return <label>Topic<select name="topic" defaultValue={value ?? ""} required><option value="" disabled>Choose a topic</option>{groups.map((g) => <optgroup key={g} label={g}>{topics.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.hidden ? `${t.title} (hidden)` : t.title}</option>)}</optgroup>)}</select></label>;
}

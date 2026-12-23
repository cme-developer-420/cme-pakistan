import Link from "next/link";
import { CARD_KINDS, type CardKind } from "@/lib/admin/cards";
import { r2Configured, r2SignedUrl } from "@/lib/r2";

export const CARD_SELECT = "*, topics(title), notes(title), textbook_chapters(title), mcqs(public_id)";
export type CardRow = { id: string; kind: CardKind; front: string; back: string; status: string; image_r2_key: string | null; topic_id: string; note_id: string | null; chapter_id: string | null; mcq_id: string | null; ai_drafted: boolean; needs_check: boolean; author_id: string | null; review_note: string | null; topics: { title: string } | null; notes: { title: string } | null; textbook_chapters: { title: string } | null; mcqs: { public_id: string | null } | null };

/** Both sides of a card and where it comes from, for the author and the checker. */
export async function CardView({ card: c }: { card: CardRow }) {
  const img = c.image_r2_key && r2Configured() ? await r2SignedUrl(c.image_r2_key, 300) : null;
  const [href, label] = c.note_id ? [`/admin/content/notes/${c.note_id}`, c.notes?.title] : c.chapter_id ? [`/admin/content/chapters/${c.chapter_id}`, c.textbook_chapters?.title] : [`/admin/content/mcqs/${c.mcq_id}`, c.mcqs?.public_id ?? "Question"];
  return (
    <div className="card"><p className="muted">{`${CARD_KINDS[c.kind]}, topic: ${c.topics?.title ?? ""}${c.ai_drafted ? ", drafted by AI" : ""}`}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt="Picture on the card" style={{ maxWidth: "100%" }} />}
      <p style={{ fontSize: 18, whiteSpace: "pre-wrap" }}><b>Front:</b>{` ${c.front}`}</p><p style={{ fontSize: 18, whiteSpace: "pre-wrap" }}><b>Back:</b>{` ${c.back}`}</p><p>Source: <Link href={href}>{label}</Link></p></div>);
}

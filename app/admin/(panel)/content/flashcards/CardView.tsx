import Link from "@/components/Link";
import { CARD_KINDS, type CardKind } from "@/lib/admin/cards";
import { r2Configured, r2SignedUrl } from "@/lib/r2";

export const CARD_SELECT = "*, topics(title), notes(title), mcqs(public_id)";
export type CardRow = { id: string; kind: CardKind; front: string; back: string; status: string; image_r2_key: string | null; topic_id: string; note_id: string | null; mcq_id: string | null; needs_check: boolean; author_id: string | null; review_note: string | null; topics: { title: string } | null; notes: { title: string } | null; mcqs: { public_id: string | null } | null };

/** Both sides of a card and what it is linked to, for the author and the checker. */
export async function CardView({ card: c }: { card: CardRow }) {
  const img = c.image_r2_key && r2Configured() ? await r2SignedUrl(c.image_r2_key, 300) : null;
  const from = c.note_id ? [`/admin/content/notes/${c.note_id}`, c.notes?.title] : c.mcq_id ? [`/admin/content/mcqs/${c.mcq_id}`, c.mcqs?.public_id ?? "Question"] : null;
  return (
    <div className="card"><p className="muted">{`${CARD_KINDS[c.kind]}, topic: ${c.topics?.title ?? ""}`}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt="Picture on the card" style={{ maxWidth: "100%" }} />}
      <p style={{ fontSize: 18, whiteSpace: "pre-wrap" }}><b>Front:</b>{` ${c.front}`}</p><p style={{ fontSize: 18, whiteSpace: "pre-wrap" }}><b>Back:</b>{` ${c.back}`}</p>{from && <p>Comes from: <Link href={from[0]!}>{from[1]}</Link></p>}</div>);
}

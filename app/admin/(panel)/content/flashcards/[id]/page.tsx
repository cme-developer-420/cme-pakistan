import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/ConfirmButton";
import type { Question } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { CARD_KINDS, sourceOptions } from "@/lib/admin/cards";
import { topicOptions } from "@/lib/admin/hierarchy";
import { requireAdmin } from "@/lib/auth/admin";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import { cardLifecycle } from "../actions";
import { CardForm } from "../CardForms";
import { CARD_SELECT, CardView, type CardRow } from "../CardView";

export default async function EditCard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]), { id } = await params, sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await createAdminClient().from("flashcards").select(CARD_SELECT).eq("id", id).maybeSingle(); if (!data) notFound();
  const c = data as unknown as CardRow, canEdit = v.role !== "reviewer", editable = canEdit && ["draft", "published", "hidden"].includes(c.status);
  const what = `“${c.front.slice(0, 80)}${c.front.length > 80 ? "…" : ""}”`, ASK: Record<string, Question> = {
    hide: { title: "Hide this card?", text: `${what} is hidden from students at once. You can show it again at any time.`, yes: "Hide" },
    unhide: { title: "Show this card again?", text: `Students can review ${what} again.`, yes: "Show" },
    recall: { title: "Take this card back?", text: `${what} becomes a draft again and leaves the list of the reviewers.`, yes: "Take back" },
    restore: { title: "Restore this card?", text: `${what} comes back. Students see it only after you show or publish it.`, yes: "Restore" },
    remove: { title: "Remove this card?", text: `${what} is removed and students stop seeing it at once. You can restore it for a few days before it is deleted for good.`, yes: "Remove", danger: true },
    confirm: { title: "Is this card still right?", text: "Confirm it only after you compared it with its changed source.", yes: "It is right" },
  };
  const life = (op: string, label: string) => <form action={cardLifecycle} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={op} /><ConfirmButton ask={ASK[op]} className={ASK[op].danger ? "btn-danger" : "btn-ghost"}>{label}</ConfirmButton></form>;
  return (
    <><Link href="/admin/content/flashcards" className="back-link"><Icon name="back" size={16} /> All flashcards</Link>
      <div className="page-head"><h2>Flashcard</h2><span className={`status-pill ${c.status}`}>{c.status.replaceAll("_", " ")}</span></div>
      <div className="stack">{sp.saved && <p className="status-ok">Saved.</p>}{c.review_note && <p className="notice">{`Reviewer’s note: ${c.review_note}`}</p>}
        {c.needs_check && <div className="notice"><p>The source of this card changed after it was checked. Compare the card with the source, then change it or confirm it.</p>{v.role !== "author" && (c.author_id !== v.id || v.role === "superadmin" ? life("confirm", "The card is still right") : <p>You wrote this card, so someone else has to confirm it.</p>)}</div>}
        <CardView card={c} />
        {editable && <CardForm key={c.status} topics={await topicOptions()} sources={await sourceOptions()} kinds={CARD_KINDS} initial={{ id, kind: c.kind, front: c.front, back: c.back, topic: c.topic_id, source: c.note_id ? `note:${c.note_id}` : "", mcq: c.mcqs?.public_id ?? "", image: c.image_r2_key && r2Configured() ? await r2SignedUrl(c.image_r2_key, 600) : undefined, live: c.status !== "draft" }} />}
        {canEdit && <div className="inline-form">{c.status === "published" && life("hide", "Hide from students")}{c.status === "hidden" && life("unhide", "Show to students again")}{c.status === "waiting_for_checking" && life("recall", "Take back to draft")}{c.status === "removed" ? life("restore", "Restore") : life("remove", "Remove")}</div>}
      </div></>);
}

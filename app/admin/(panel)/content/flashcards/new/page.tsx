import { requireAdmin } from "@/lib/auth/admin";
import { CARD_KINDS, sourceOptions } from "@/lib/admin/cards";
import { aiConfigured } from "@/lib/ai/provider";
import { CardForm, DraftForm } from "../CardForms";

export const maxDuration = 120; // drafting waits for the AI

export default async function NewCard() {
  await requireAdmin(["author", "superadmin"]);
  const sources = await sourceOptions();
  return <div className="stack"><h2>Add flashcards</h2>{aiConfigured() ? <DraftForm sources={sources} /> : <p className="notice">AI is not set up, so cards can only be written by hand.</p>}<h2>Write one card</h2><CardForm sources={sources} kinds={CARD_KINDS} /></div>;
}

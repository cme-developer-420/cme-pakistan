"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { CARD_KINDS, draftCards, findSource, type CardKind } from "@/lib/admin/cards";
import { storeImage } from "@/lib/admin/images";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/admin";
import { r2Configured, r2Delete } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";

export type CardMsg = { error?: string };
const LIST = "/admin/content/flashcards", str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveCard(_: CardMsg, fd: FormData): Promise<CardMsg> {
  const me = await requireAdmin(["author", "superadmin"]), db = createAdminClient(), id = str(fd, "id"), submit = fd.get("intent") === "submit";
  const kind = str(fd, "kind") as CardKind, front = str(fd, "front"), back = str(fd, "back");
  if (!(kind in CARD_KINDS)) return { error: "Choose the kind of card." };
  if (!front || front.length > 1000) return { error: "Write the front of the card (up to 1,000 characters)." };
  if (!back || back.length > 2000) return { error: "Write the back of the card (up to 2,000 characters)." };
  const source = await findSource(str(fd, "source"), str(fd, "mcq")); if (typeof source === "string") return { error: source };
  const { data: cur } = id ? await db.from("flashcards").select("id, status, image_r2_key").eq("id", id).maybeSingle() : { data: null };
  if (id && !cur) return { error: "This card no longer exists." };
  if (cur && !["draft", "published", "hidden"].includes(cur.status)) return { error: "This card is waiting for checking. Take it back to draft first." };
  if (cur && cur.status !== "draft" && !submit) return { error: "A change to a card students have seen must be sent for checking." };
  const f = fd.get("image"); let key = kind === "image" ? cur?.image_r2_key ?? null : null;
  if (kind === "image" && f instanceof File && f.size > 0) {
    if (!r2Configured()) return { error: "File storage (R2) is not set up, so the picture cannot be saved." };
    try { key = await storeImage(f, "card-images"); } catch (e) { return { error: e instanceof Error ? e.message : "The picture was not saved." }; }
  }
  if (kind === "image" && !key && submit) return { error: "Add the picture before sending this card for checking." };
  const row = { ...source, kind, front, back, image_r2_key: key };
  let card = id;
  if (cur) { // the person who changes a card becomes its author, so somebody else has to check it again
    const { data, error } = await db.from("flashcards").update({ ...row, status: "draft", author_id: me.id, reviewer_id: null, review_note: null, needs_check: false }).eq("id", id).eq("status", cur.status).select("id");
    if (error || !data?.length) return { error: "The card was not saved. Please try again." };
    if (cur.image_r2_key && cur.image_r2_key !== key && r2Configured()) await r2Delete(cur.image_r2_key);
  } else {
    const { data, error } = await db.from("flashcards").insert({ ...row, author_id: me.id, status: "draft" }).select("id").single();
    if (error || !data) return { error: "The card was not saved. Please try again." };
    card = data.id;
  }
  if (submit) { const { error } = await db.from("flashcards").update({ status: "waiting_for_checking" }).eq("id", card); if (error) return { error: "The card is saved as a draft but was not sent. Please try again." }; }
  await audit(me.id, cur ? "card.edited" : "card.created", "flashcards", card);
  revalidatePath(LIST); redirect(`${LIST}/${card}?saved=1`);
}

/** AI drafts: saved as drafts of the person who asked. They still have to be read, sent and checked one by one. */
export async function draftWithAi(_: CardMsg, fd: FormData): Promise<CardMsg> {
  const me = await requireAdmin(["author", "superadmin"]), ids = [...new Set(str(fd, "mcqs").split(/[\s,;]+/).filter(Boolean))], page = (k: string) => Math.max(0, Math.trunc(Number(fd.get(k)) || 0));
  if (ids.length > 10) return { error: "Choose up to 10 questions at a time." };
  const r = await draftCards(str(fd, "source"), ids, page("from"), page("to")); if (typeof r === "string") return { error: r };
  const { error } = await createAdminClient().from("flashcards").insert(r.cards.map((c) => ({ ...c, author_id: me.id, ai_drafted: true, status: "draft" })));
  if (error) return { error: "The drafts were not saved. Please try again." };
  await audit(me.id, "card.ai_drafted", "flashcards", null, { n: r.cards.length });
  revalidatePath(LIST); redirect(`${LIST}?status=draft&drafted=${r.cards.length}&read=${encodeURIComponent(r.read)}`);
}

/** Drafts ticked in the list: send for checking, or remove. */
export async function manyCards(fd: FormData) {
  const me = await requireAdmin(["author", "superadmin"]), ids = fd.getAll("id").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 100), to = fd.get("op") === "remove" ? "removed" : "waiting_for_checking";
  let n = 0;
  if (ids.length) {
    let q = createAdminClient().from("flashcards").update({ status: to }).in("id", ids).eq("status", "draft");
    if (to !== "removed") q = q.or("kind.neq.image,image_r2_key.not.is.null");
    n = (await q.select("id")).data?.length ?? 0;
    await audit(me.id, `card.${to}`, "flashcards", null, { n });
  }
  revalidatePath(LIST); redirect(`${LIST}?status=draft&${to === "removed" ? "removed" : "sent"}=${n}`);
}

export async function cardLifecycle(fd: FormData) {
  const op = str(fd, "op"), id = str(fd, "id"), db = createAdminClient();
  const me = await requireAdmin(op === "confirm" ? ["reviewer", "superadmin"] : ["author", "superadmin"]);
  const { data: c } = await db.from("flashcards").select("status, author_id, image_r2_key").eq("id", id).maybeSingle(); if (!c) return;
  const next: Record<string, [string[], string]> = { hide: [["published"], "hidden"], unhide: [["hidden"], "published"], recall: [["waiting_for_checking"], "draft"], remove: [["draft", "waiting_for_checking", "published", "hidden"], "removed"], restore: [["removed"], "hidden"] };
  if (op === "confirm") { if (c.author_id !== me.id) await db.from("flashcards").update({ needs_check: false, reviewer_id: me.id }).eq("id", id); }
  else if (op === "purge" && c.status === "removed") {
    if (c.image_r2_key && r2Configured()) await r2Delete(c.image_r2_key);
    await db.from("flashcards").delete().eq("id", id);
  } else if (next[op]?.[0].includes(c.status)) await db.from("flashcards").update({ status: next[op][1] }).eq("id", id);
  else return;
  await audit(me.id, `card.${op}`, "flashcards", id);
  revalidatePath(LIST); revalidatePath(`${LIST}/${id}`); revalidatePath("/admin/content/removed");
}

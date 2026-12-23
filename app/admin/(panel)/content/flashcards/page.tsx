import { GetForm, SubmitButton } from "@/components/Form";
import Link from "next/link";
import { CARD_KINDS, type CardKind } from "@/lib/admin/cards";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { manyCards } from "./actions";

const PAGE = 50, STATUSES = ["draft", "waiting_for_checking", "published", "hidden"];
type Params = { q?: string; status?: string; page?: string; drafted?: string; read?: string; sent?: string; removed?: string };

export default async function CardList({ searchParams }: { searchParams: Promise<Params> }) {
  const v = await requireAdmin(["author", "reviewer", "superadmin"]), sp = await searchParams, db = createAdminClient(), canEdit = v.role !== "reviewer";
  const q = (sp.q ?? "").trim().slice(0, 100).replace(/[%,()"\\]/g, " "), page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1), check = sp.status === "check", drafts = sp.status === "draft" && canEdit;
  let query = db.from("flashcards").select("id, kind, front, status, ai_drafted, needs_check, topics(title)", { count: "exact" }).neq("status", "removed");
  if (check) query = query.eq("needs_check", true); else if (STATUSES.includes(sp.status ?? "")) query = query.eq("status", sp.status!);
  if (q) query = query.or(`front.ilike.%${q}%,back.ilike.%${q}%`);
  const [{ data, count, error }, { count: flagged }, { data: limit }] = await Promise.all([query.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1),
    db.from("flashcards").select("id", { count: "exact", head: true }).eq("needs_check", true).neq("status", "removed"), db.from("site_settings").select("value").eq("key", "flashcard_new_per_day").maybeSingle()]);
  if (error) return <p className="notice">Flashcards are not available: the database update 0020 has not been run.</p>;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE)), href = (p: number) => `/admin/content/flashcards?${new URLSearchParams({ ...(q && { q }), ...(sp.status && { status: sp.status }), page: String(p) })}`;
  const rows = data?.map((c) => (
    <tr key={c.id}>{drafts && <td><input type="checkbox" name="id" value={c.id} aria-label={`Choose: ${c.front.slice(0, 60)}`} /></td>}<td><Link href={`/admin/content/flashcards/${c.id}`}><b>{c.front.slice(0, 120)}</b></Link>{c.ai_drafted && <span className="muted"> (AI draft)</span>}</td><td>{CARD_KINDS[c.kind as CardKind]}</td><td>{(c.topics as unknown as { title: string } | null)?.title}</td>
      <td><span className={`status-pill ${c.status}`}>{c.status.replaceAll("_", " ")}</span>{c.needs_check && <span className="status-off"> Source changed</span>}</td></tr>));
  const table = <div className="card table-wrap"><table className="t"><thead><tr>{drafts && <th><span className="sr-only">Choose</span></th>}<th>Front</th><th>Kind</th><th>Topic</th><th>Status</th></tr></thead><tbody>{rows?.length ? rows : <tr><td colSpan={5} className="muted">No cards here.</td></tr>}</tbody></table></div>;
  return (
    <div className="stack">
      {sp.drafted && <p className="status-ok">{`${sp.drafted} drafts saved from ${sp.read?.slice(0, 120) ?? ""}. Read each one, then send the good ones for checking.`}</p>}{sp.sent && <p className="status-ok">{`${sp.sent} sent for checking.`}</p>}{sp.removed && <p className="status-ok">{`${sp.removed} removed.`}</p>}
      {!limit?.value && <p className="notice">Nobody can publish cards yet: the number of new cards a day is not set. An operations member can fill it in under Settings.</p>}
      {!!flagged && !check && <p className="notice">{`The source of ${flagged} ${flagged === 1 ? "card has" : "cards have"} changed. `}<Link href="/admin/content/flashcards?status=check">Check them again</Link></p>}
      <GetForm action="/admin/content/flashcards" className="inline-form admin-find" role="search"><input name="q" defaultValue={q} placeholder="Find a word" aria-label="Search cards" style={{ minHeight: 44, minWidth: 220, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 10 }} />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" style={{ minHeight: 44, padding: "0 12px", border: "1px solid var(--border-strong)", borderRadius: 8, background: "var(--surface)", font: "inherit" }}><option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}<option value="check">source changed</option></select>
        <SubmitButton className="btn-ghost" busy="Searching…">Search</SubmitButton>{canEdit && <Link className="btn-primary" style={{ display: "inline-grid", placeItems: "center", padding: "0 18px" }} href="/admin/content/flashcards/new">Add flashcards</Link>}</GetForm>
      {drafts ? <form action={manyCards} className="stack">{table}{!!rows?.length && <div className="inline-form"><SubmitButton className="btn-primary" busy="Sending…" name="op" value="send">Send the ticked cards for checking</SubmitButton><SubmitButton className="btn-ghost" busy="Removing…" name="op" value="remove">Remove the ticked cards</SubmitButton></div>}</form> : table}
      <div className="inline-form">{page > 1 && <Link className="btn-ghost" href={href(page - 1)}>Previous</Link>}<span>{`Page ${page} of ${pages}`}</span>{page < pages && <Link className="btn-ghost" href={href(page + 1)}>Next</Link>}</div>
    </div>);
}

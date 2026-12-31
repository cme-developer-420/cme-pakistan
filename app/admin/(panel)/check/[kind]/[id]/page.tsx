import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { topicOptions } from "@/lib/admin/hierarchy";
import { NOTE_KIND, plural, type NoteKind } from "@/lib/student/catalog";
import { audit } from "@/lib/audit";
import { CARD_SELECT, CardView, type CardRow } from "../../../content/flashcards/CardView";
import { mcqPreview } from "@/lib/admin/preview";
import { McqPreview } from "../../../content/mcqs/McqPreview";
import { publishItem, sendBack } from "../../actions";

type Opt = { label: string; text: string; explanation: string | null; is_correct: boolean };

/** Link to a private PDF, for the person checking it only (10 minutes). */
async function openPdf(key?: string | null, pages?: number | null) {
  return key && r2Configured() ? <a className="link" href={await r2SignedUrl(key, 600)} target="_blank" rel="noreferrer">{`Open the PDF${pages ? ` (${plural(pages, "page")})` : ""}`}</a> : <span className="muted">No file</span>;
}

export default async function ReviewItem({ params, searchParams }: { params: Promise<{ kind: string; id: string }>; searchParams: Promise<{ error?: string }> }) {
  const me = await requireAdmin(["reviewer", "superadmin"]);
  const { kind, id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createAdminClient();
  let body: React.ReactNode; let authorId: string | null = null; let status = "";

  if (kind === "mcq") {
    const { data: m } = await db.from("mcqs").select("*, mcq_options(*), topics(title)").eq("id", id).maybeSingle();
    if (!m) notFound();
    authorId = m.author_id; status = m.status;
    body = <><p className="muted">{`Topic: ${(m.topics as { title: string }).title}`}</p><div className="card"><McqPreview {...(await mcqPreview(m, m.mcq_options))} /></div></>;
  } else if (kind === "edit") {
    const { data: e } = await db.from("content_edits").select("*").eq("id", id).maybeSingle();
    if (!e) notFound();
    authorId = e.author_id; status = e.status === "waiting_for_checking" ? "waiting_for_checking" : e.status;
    const p = e.payload as { key_point?: string | null; new_image_key?: string | null; remove_image?: boolean; new_explanation_image_key?: string | null; remove_explanation_image?: boolean; stem?: string; options?: Opt[]; title?: string; kind?: NoteKind; topic_id?: string; r2_key?: string; page_count?: number; file?: string };
    if (p.options) { // the changed question with the pictures it will have
      const { data: m } = await db.from("mcqs").select("image_r2_key, explanation_image_r2_key, formatted").eq("id", e.target_id).maybeSingle();
      const row = { formatted: m?.formatted, stem: p.stem ?? "", key_point: p.key_point, image_r2_key: p.new_image_key ?? (p.remove_image ? null : m?.image_r2_key), explanation_image_r2_key: p.new_explanation_image_key ?? (p.remove_explanation_image ? null : m?.explanation_image_r2_key) };
      body = <div className="card"><McqPreview {...(await mcqPreview(row, p.options))} /></div>;
    } else {
      const [{ data: n }, topics] = await Promise.all([db.from("notes").select("title,kind,topic_id,page_count,r2_key").eq("id", e.target_id).maybeSingle(), topicOptions()]);
      const path = (t?: string) => topics.find((x) => x.id === t)?.label ?? "", kindOf = (k?: string) => NOTE_KIND[k as NoteKind];
      const rows = [["Title", n?.title, p.title], ["Kind", kindOf(n?.kind), kindOf(p.kind)], ["Topic", path(n?.topic_id), p.topic_id && path(p.topic_id)], ["PDF", await openPdf(n?.r2_key, n?.page_count), p.r2_key ? await openPdf(p.r2_key, p.page_count) : p.file && "The new PDF is still being read"]] as const;
      body = <div className="card"><h2>{`Change to “${n?.title ?? "deleted notes"}”`}</h2><div className="table-wrap"><table className="t"><thead><tr><th /><th>Now</th><th>After publishing</th></tr></thead><tbody>{rows.map(([l, now, then]) => <tr key={l}><th scope="row">{l}</th><td>{now}</td><td>{then ? <b>{then}</b> : <span className="muted">No change</span>}</td></tr>)}</tbody></table></div></div>;
    }
  } else if (kind === "note") {
    const [{ data: n }, topics] = await Promise.all([db.from("notes").select("title,kind,topic_id,page_count,r2_key,status,author_id").eq("id", id).maybeSingle(), topicOptions()]);
    if (!n) notFound();
    authorId = n.author_id; status = n.status;
    body = <div className="card"><h2>{n.title}</h2><p className="muted">{`${NOTE_KIND[n.kind as NoteKind]}. ${topics.find((t) => t.id === n.topic_id)?.label ?? ""}`}</p>{await openPdf(n.r2_key, n.page_count)}</div>;
  } else if (kind === "mock") {
    const { data: k } = await db.from("mock_exams").select("*, mock_exam_questions(mcq_id)").eq("id", id).maybeSingle();
    if (!k) notFound();
    authorId = k.author_id; status = k.status;
    body = <div className="card"><h2>{k.title}</h2><p>{`${(k.mock_exam_questions as unknown[]).length} questions · ${k.time_limit_minutes ?? ""} minutes`}</p></div>;
  } else if (kind === "card") {
    const { data: c } = await db.from("flashcards").select(CARD_SELECT).eq("id", id).maybeSingle();
    if (!c) notFound();
    authorId = c.author_id; status = c.status;
    body = <CardView card={c as unknown as CardRow} />;
  } else notFound();
  if (status === "waiting_for_checking") await audit(me.id, "review.opened", { mcq: "mcqs", note: "notes", mock: "mock_exams", card: "flashcards", edit: "content_edits" }[kind]!, id); // counts towards "Publish all"

  const mine = authorId === me.id && me.role !== "superadmin"; // a superadmin may publish their own work
  return (
    <div className="stack">
      <Link href="/admin/check" className="back-link"><Icon name="back" size={16} /> Back to the list</Link>
      {sp.error && <p className="error" role="alert">{sp.error}</p>}
      {body}
      {status === "waiting_for_checking" && (mine
        ? <p className="notice">You wrote this, so someone else has to check and publish it.</p>
        : (
          <div className="card form">
            <form action={publishItem} className="inline-form"><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><SubmitButton className="btn-primary" busy="Publishing…">Publish</SubmitButton></form>
            <form action={sendBack} className="form"><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
              <label>Send back with a short note<textarea name="note" required /></label><SubmitButton className="btn-ghost" busy="Sending…">Send back</SubmitButton></form>
          </div>
        ))}
    </div>
  );
}

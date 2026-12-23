import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
import { topicOptions } from "@/lib/admin/hierarchy";
import { NOTE_KIND, plural, type NoteKind } from "@/lib/student/catalog";
import { audit } from "@/lib/audit";
import { CARD_SELECT, CardView, type CardRow } from "../../../content/flashcards/CardView";
import { publishItem, sendBack } from "../../actions";

type Opt = { label: string; text: string; explanation: string | null; is_correct: boolean };

function McqView({ stem, options, imageUrl }: { stem: string; options: Opt[]; imageUrl?: string }) {
  return (
    <div className="card">
      <p style={{ fontSize: 18 }}>{stem}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {imageUrl && <img src={imageUrl} alt="Question" style={{ maxWidth: "100%" }} />}
      <ul className="list">{options.map((o) => (
        <li key={o.label}><b>{`${o.label}.`}</b>{` ${o.text} `}{o.is_correct && <span className="status-ok">correct</span>}<br /><span className="muted">{o.explanation}</span></li>
      ))}</ul>
    </div>
  );
}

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
    const img = m.image_r2_key && r2Configured() ? await r2SignedUrl(m.image_r2_key, 300) : undefined;
    body = <><p className="muted">{`Topic: ${(m.topics as { title: string }).title}`}</p><McqView stem={m.stem} imageUrl={img} options={[...m.mcq_options].sort((a: { position: number }, b: { position: number }) => a.position - b.position)} /></>;
    await audit(me.id, "review.opened", "mcqs", id);
  } else if (kind === "edit") {
    const { data: e } = await db.from("content_edits").select("*").eq("id", id).maybeSingle();
    if (!e) notFound();
    authorId = e.author_id; status = e.status === "waiting_for_checking" ? "waiting_for_checking" : e.status;
    const p = e.payload as { stem?: string; options?: Opt[]; title?: string; kind?: NoteKind; topic_id?: string; r2_key?: string; page_count?: number };
    if (p.options) body = <McqView stem={p.stem ?? ""} options={p.options} />;
    else {
      const [{ data: n }, topics] = await Promise.all([db.from("notes").select("title,kind,topic_id,page_count,r2_key").eq("id", e.target_id).maybeSingle(), topicOptions()]);
      const path = (t?: string) => topics.find((x) => x.id === t)?.label ?? "", kindOf = (k?: string) => NOTE_KIND[k as NoteKind];
      const rows = [["Title", n?.title, p.title], ["Kind", kindOf(n?.kind), kindOf(p.kind)], ["Topic", path(n?.topic_id), p.topic_id && path(p.topic_id)], ["PDF", await openPdf(n?.r2_key, n?.page_count), p.r2_key && (await openPdf(p.r2_key, p.page_count))]] as const;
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

  const mine = authorId === me.id;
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
              <label>Send back with a short note<textarea name="note" required maxLength={500} /></label><SubmitButton className="btn-ghost" busy="Sending…">Send back</SubmitButton></form>
          </div>
        ))}
    </div>
  );
}

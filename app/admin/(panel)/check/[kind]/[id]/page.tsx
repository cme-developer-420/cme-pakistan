import { Icon } from "@/components/Icon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Configured, r2SignedUrl } from "@/lib/r2";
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
    const p = e.payload as { stem?: string; options?: Opt[]; title?: string };
    body = p.options ? <McqView stem={p.stem ?? ""} options={p.options} /> : <div className="card">{`A new PDF file or a change of topics/pages for a published ${e.target_kind ?? ""}. `}<Link href={`/admin/content/${e.target_kind === "note" ? "notes" : e.target_kind === "chapter" ? "chapters" : "mcqs"}/${e.target_id}`}>Open the current version</Link></div>;
  } else if (kind === "note" || kind === "chapter") {
    const table = kind === "note" ? "notes" : "textbook_chapters";
    const { data: n } = await db.from(table).select("*").eq("id", id).maybeSingle();
    if (!n) notFound();
    authorId = n.author_id; status = n.status;
    const url = n.r2_key && r2Configured() ? await r2SignedUrl(n.r2_key, 600) : null;
    body = <div className="card"><h2>{n.title}</h2><p className="muted">{n.page_count ?? "?"}{` pages · text ${n.text_status ?? ""}`}</p>{url ? <a className="btn-ghost" style={{ display: "inline-grid", placeItems: "center" }} href={url} target="_blank" rel="noreferrer">Open the PDF (opens for checking only)</a> : <p className="muted">File storage not available.</p>}</div>;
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
            <form action={publishItem} className="inline-form"><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><button className="btn-primary" style={{ padding: "0 24px" }}>Publish</button></form>
            <form action={sendBack} className="form"><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
              <label>Send back with a short note<textarea name="note" /></label><button className="btn-ghost">Send back</button></form>
          </div>
        ))}
    </div>
  );
}

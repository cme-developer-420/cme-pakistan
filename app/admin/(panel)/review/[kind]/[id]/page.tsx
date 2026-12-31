import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { McqPicture } from "@/components/McqOptions";
import { PdfViewer } from "@/components/PdfViewer";
import { requireAdmin } from "@/lib/auth/admin";
import { mcqPreview } from "@/lib/admin/preview";
import { r2Configured, r2File, r2Picture } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import { McqPreview } from "../../../content/mcqs/McqPreview";
import { sendReport } from "../../actions";

/** One item to read. A note is drawn page by page in the site's own reader: there is no file to save and no button for it. */
export default async function ReviewRead({ params, searchParams }: { params: Promise<{ kind: string; id: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireAdmin(["student_review", "superadmin"]);
  const { kind, id } = await params, sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id) || !["mcq", "note", "card"].includes(kind)) notFound();
  const db = createAdminClient(), shown = ["published", "waiting_for_checking"];
  let body: React.ReactNode, topic = "";
  if (kind === "mcq") {
    const { data: m } = await db.from("mcqs").select("*, mcq_options(*)").eq("id", id).in("status", shown).maybeSingle();
    if (!m) notFound();
    topic = m.topic_id;
    body = <div className="card"><h2>{m.public_id ?? "New question"}</h2><McqPreview {...(await mcqPreview(m, m.mcq_options))} /></div>;
  } else if (kind === "note") {
    const { data: n } = await db.from("notes").select("title,topic_id,r2_key").eq("id", id).in("status", shown).maybeSingle();
    if (!n) notFound();
    topic = n.topic_id;
    body = <div className="card"><h2>{n.title}</h2>{n.r2_key && r2Configured() ? <PdfViewer file={await r2File(n.r2_key, 600)} aiLocked source={`review:${id}`} start={null} /> : <p className="muted">No file.</p>}</div>;
  } else {
    const { data: c } = await db.from("flashcards").select("front,back,topic_id,image_r2_key").eq("id", id).in("status", shown).maybeSingle();
    if (!c) notFound();
    topic = c.topic_id;
    body = <div className="card"><h2>Flashcard</h2>{c.image_r2_key && r2Configured() && <McqPicture className="q-img" pic={await r2Picture(c.image_r2_key, 600)} alt="Picture on the card" />}<p><b>Front</b></p><p className="review-stem">{c.front}</p><p><b>Back</b></p><p className="review-stem">{c.back}</p></div>;
  }
  return (
    <div className="stack">
      <Link href={`/admin/review?topic=${topic}`} className="back-link"><Icon name="back" size={16} /> Back to the topic</Link>
      {sp.error && <p className="error" role="alert">{sp.error}</p>}
      {body}
      <form action={sendReport} className="card form">
        <h2>Your report</h2>
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
        <label className="inline-form"><input type="radio" name="verdict" value="right" required /> Correct</label>
        <label className="inline-form"><input type="radio" name="verdict" value="wrong" /> Not correct</label>
        <label>What is wrong? (needed if not correct)<textarea name="comment" rows={4} /></label>
        <div className="inline-form"><SubmitButton className="btn-primary" busy="Sending…">Send report</SubmitButton></div>
      </form>
    </div>
  );
}

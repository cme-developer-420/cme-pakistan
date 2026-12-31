import { SubmitButton } from "@/components/Form";
import Link from "@/components/Link";
import { Empty } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { pktDayTime } from "@/lib/time";
import { closeReport } from "../actions";

const KIND = { mcq: ["MCQ", "mcqs", "public_id,stem", "mcqs"], note: ["Notes", "notes", "title", "notes"], card: ["Flashcard", "flashcards", "front", "flashcards"] } as const;

/** What the student reviewers said, for the people who can put it right. */
export default async function ReviewReports({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  await requireAdmin(["author", "superadmin"]);
  const sp = await searchParams, db = createAdminClient(), status = sp.done ? "done" : "open";
  const { data: reports } = await db.from("review_reports").select("*").eq("status", status).order("created_at", { ascending: false }).limit(200);
  const names = new Map(((await db.from("profiles").select("id,display_name").in("id", [...new Set((reports ?? []).map((r) => r.reviewer_id))])).data ?? []).map((p) => [p.id, p.display_name]));
  const titles = new Map<string, string>();
  for (const [k, [, table, cols]] of Object.entries(KIND)) {
    const ids = [...new Set((reports ?? []).filter((r) => r.kind === k).map((r) => r.item_id))];
    if (ids.length) for (const x of ((await db.from(table).select(`id,${cols}`).in("id", ids)).data ?? []) as unknown as Record<string, string>[]) titles.set(x.id, `${x.public_id ?? ""} ${x.stem ?? x.title ?? x.front}`.trim().slice(0, 120));
  }
  return (
    <div className="stack">
      <div className="page-head"><h1>Review reports</h1></div>
      <nav className="tabs" aria-label="Reports"><Link href="/admin/review/reports" aria-current={!sp.done ? "page" : undefined}>Open</Link><Link href="/admin/review/reports?done=1" aria-current={sp.done ? "page" : undefined}>Done</Link></nav>
      {!reports?.length && <Empty icon="checkfile" title={sp.done ? "Nothing closed yet" : "No open reports"}>Reports from Student Review accounts appear here.</Empty>}
      {reports?.map((r) => {
        const [label, , , path] = KIND[r.kind as keyof typeof KIND];
        return (
          <article key={r.id} className="card">
            <p><span className={`status-pill ${r.is_correct ? "published" : "bad"}`}>{r.is_correct ? "Correct" : "Not correct"}</span>{` ${label} · ${names.get(r.reviewer_id) ?? "Someone"} · ${pktDayTime(r.created_at)}`}</p>
            <p>{titles.has(r.item_id) ? <Link href={`/admin/content/${path}/${r.item_id}`}>{titles.get(r.item_id)}</Link> : <span className="muted">The item no longer exists.</span>}</p>
            {r.comment && <p style={{ whiteSpace: "pre-wrap" }}>{r.comment}</p>}
            {r.status === "open" && <form action={closeReport}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn-ghost" busy="Saving…">Mark as done</SubmitButton></form>}
          </article>);
      })}
    </div>
  );
}

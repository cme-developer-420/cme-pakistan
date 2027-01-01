import { NextResponse, type NextRequest } from "next/server";
import { requireViewer } from "@/lib/auth/session";
import { loadKeys, loadQuestions } from "@/lib/student/quiz";
import { nextCard, reviewCard, type StudyScope } from "@/lib/student/card-actions";

const ID = /^[0-9a-f-]{36}$/;

/** What the student screens ask the server for while an admin looks at them in Student preview. GET only and read only: nothing is stored.
 *  Anyone who is not previewing gets 404, so this cannot be used to read an answer key before answering. */
export async function GET(req: NextRequest) {
  const v = await requireViewer();
  if (!v.preview) return new NextResponse(null, { status: 404 });
  const p = req.nextUrl.searchParams, op = p.get("op");
  if (op === "key") {
    const id = p.get("mcq") ?? "";
    if (!ID.test(id) || !(await loadQuestions([id])).length) return NextResponse.json(null, { status: 404 }); // only a question this plan may read
    return NextResponse.json(await loadKeys([id]));
  }
  if (op === "card") return NextResponse.json(await reviewCard(p.get("topic") ?? "", Number(p.get("n")))); // Review all: one card by number
  if (op === "next") { // Study: the next card of a set, skipping the ones already seen in this look
    let scope: StudyScope = {};
    try { scope = JSON.parse(p.get("scope") ?? "{}") as StudyScope; } catch { return NextResponse.json(null, { status: 400 }); }
    return NextResponse.json(await nextCard(scope, (p.get("skip") ?? "").split(",").filter(Boolean)));
  }
  return NextResponse.json(null, { status: 404 });
}

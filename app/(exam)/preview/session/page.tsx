import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { loadQuestions } from "@/lib/student/quiz";
import { idsForStart } from "@/lib/student/start";
import { Banner, Crumbs, listWords } from "@/components/ui";
import { getCatalog, placeOf, placesOf } from "@/lib/student/catalog";
import { Runner } from "../../Runner";

/** Student preview of Tutor / Practice: the same screen a student gets, but built on the fly. Nothing is stored; there is no session row. */
export default async function PreviewSession({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireViewer();
  if (!v.preview) notFound();
  const q = await searchParams, p = new URLSearchParams(q);
  const tutor = q.mode !== "practice";
  const items = await loadQuestions((await idsForStart(p, v.id)).slice(0, 100));
  if (!items.length) notFound();
  const cat = await getCatalog(), places = placesOf(cat, items.map((i) => i.topicId)), one = Object.keys(places).length === 1 ? placeOf(cat, Object.keys(places)[0]) : null;
  const mods = [...new Set(Object.values(places).map((x) => x.mod))], subjects = [...new Set(Object.values(places).map((x) => x.subject))];
  const trail: [string, string][] = one ? [["MCQ Bank", "/qbank"], [one.block.title, `/qbank?block=${one.block.id}`], [one.mod.title, `/qbank?module=${one.mod.id}`], [one.subject.title, `/qbank?subject=${one.subject.id}`]] : [["MCQ Bank", "/qbank"]];
  return (
    <>
      <Crumbs items={trail} />
      {tutor ? <Banner title="Tutor Mode" of={subjects.length === 1 ? subjects[0] : mods[0]} text="One question at a time, explained as soon as you answer, with the notes beside it." />
        : <Banner title="Practice Mode" of={subjects.length === 1 ? subjects[0] : mods[0]} text={one ? `${one.block.title}, ${one.mod.title}, ${one.subject.title}` : listWords(mods.slice(0, 3))} />}
      <Runner sessionId="preview" mode={tutor ? "tutor" : "practice"} area="qbank" items={items} initial={{}} revealed={{}} bookmarked={[]} flagged={[]}
        startedAgoMs={0} remainingMs={null} aiLocked={v.plan === "free"} places={places} preview />
    </>
  );
}

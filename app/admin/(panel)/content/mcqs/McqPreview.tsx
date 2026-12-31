import { McqOptions, McqPicture } from "@/components/McqOptions";
import { Rich } from "@/components/Rich";
import type { Shown } from "@/lib/admin/preview";

/** The question as a student sees it after answering, for the author, the checker and the import. */
export function McqPreview({ stem, rich, image, options, answer }: Shown) {
  return <div className="mcq-preview">{rich ? <Rich className="review-stem" blocks={rich} /> : <p className="review-stem">{stem}</p>}{image && <McqPicture className="q-img" pic={image} alt="Picture in the question" />}<McqOptions options={options} answer={answer} /></div>;
}

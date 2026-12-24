import { McqOptions, McqPicture } from "@/components/McqOptions";
import type { Shown } from "@/lib/admin/preview";

/** The question as a student sees it after answering, for the author, the checker and the import. */
export function McqPreview({ stem, image, options, answer }: Shown) {
  return <div className="mcq-preview"><p className="review-stem">{stem}</p>{image && <McqPicture className="q-img" pic={image} alt="Picture in the question" />}<McqOptions options={options} answer={answer} /></div>;
}

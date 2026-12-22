import { redirect } from "next/navigation";

/** The Mistake Book lives in Saved Work. */
export default function WrongReview() { redirect("/bookmarks?show=mistakes"); }

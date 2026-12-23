import Image, { type StaticImageData } from "next/image";
import anatomy from "@/public/pics/anatomy.jpg";
import biochemistry from "@/public/pics/biochemistry.jpg";
import blockA from "@/public/pics/block-a.jpg";
import blockB from "@/public/pics/block-b.jpg";
import blockC from "@/public/pics/block-c.jpg";
import blood from "@/public/pics/blood.jpg";
import cvs from "@/public/pics/cvs.jpg";
import embryology from "@/public/pics/embryology.jpg";
import foundation from "@/public/pics/foundation.jpg";
import histology from "@/public/pics/histology.jpg";
import minors from "@/public/pics/minors.jpg";
import msk from "@/public/pics/msk.jpg";
import physiology from "@/public/pics/physiology.jpg";
import respiratory from "@/public/pics/respiratory.jpg";
import blockAModules from "@/public/pics/block-a-modules.jpg";
import cardiovascular from "@/public/pics/cardiovascular.jpg";
import dashboard from "@/public/pics/dashboard-hero.jpg";
import flashcards from "@/public/pics/flashcards-card.jpg";
import foundationHero from "@/public/pics/foundation-hero.jpg";
import lecture from "@/public/pics/lecture-card.jpg";
import mcqBank from "@/public/pics/mcq-bank-hero.jpg";
import mocks from "@/public/pics/mock-tests-hero.jpg";
import notes from "@/public/pics/notes-hero.jpg";
import physiologyTopics from "@/public/pics/physiology-topics.jpg";
import planner from "@/public/pics/planner-card.jpg";
import practice from "@/public/pics/practice-mode.jpg";
import revision from "@/public/pics/revision-card.jpg";
import revisionHero from "@/public/pics/revision-hero.jpg";
import textbook from "@/public/pics/textbook-card.jpg";

/** The one supplied picture of each block, module and subject, and the point to keep in view when it is cropped wide.
 *  A picture is never lent to another term; a name without a picture shows none. */
const TERM: Record<string, [StaticImageData, string]> = {
  "Block A": [blockA, "50% 45%"], "Block B": [blockB, "60% 50%"], "Block C": [blockC, "50% 55%"],
  Foundation: [foundation, "50% 45%"], Blood: [blood, "40% 45%"], MSK: [msk, "50% 32%"], CVS: [cvs, "50% 50%"], Respiratory: [respiratory, "50% 45%"],
  Anatomy: [anatomy, "50% 30%"], Physiology: [physiology, "50% 32%"], Biochemistry: [biochemistry, "35% 40%"], Histology: [histology, "50% 25%"], Embryology: [embryology, "78% 45%"], Minors: [minors, "50% 50%"],
};

/** Feature pictures, each with its own slot: wide heroes, and the tops of wide cards. They come from the wireframe drawings at
 *  their true size (360 to 690px wide), so a slot must never be larger than its file: scripts/shots.mjs reports ENLARGED. */
const FEATURE = { dashboard, mcqBank, foundationHero, blockAModules, physiologyTopics, cardiovascular, practice, notes, lecture, textbook, revision, revisionHero, flashcards, mocks, planner };
export type Feature = keyof typeof FEATURE;

/** Every picture sits beside its own title, so it is decoration for a screen reader. The parent sets a landscape box. */
export function TermPic({ of, sizes, priority }: { of: string; sizes: string; priority?: boolean }) {
  const [src, at] = TERM[of] ?? [];
  return src ? <Image src={src} alt="" quality={85} sizes={sizes} priority={priority} style={{ objectPosition: at }} data-pic={of} /> : null;
}
export function FeaturePic({ name, sizes, priority }: { name: Feature; sizes: string; priority?: boolean }) {
  return <Image src={FEATURE[name]} alt="" quality={92} sizes={sizes} priority={priority} data-pic={name} />;
}
/** Width over height, so a banner can show the whole picture, and its real height, so a tall banner never enlarges it. */
export const shapeOf = (name: Feature) => ({ shape: (FEATURE[name].width / FEATURE[name].height).toFixed(2), tall: FEATURE[name].height });

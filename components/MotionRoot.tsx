"use client";

import { LazyMotion, MotionConfig } from "motion/react";

const features = () => import("./motion-features").then((m) => m.default);

/** Motion for panels and menus only. The animation code loads after the page; "reduce motion" is respected everywhere. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <LazyMotion features={features} strict><MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>{children}</MotionConfig></LazyMotion>;
}

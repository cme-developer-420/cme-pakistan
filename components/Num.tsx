"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

const never = () => () => {};

/** A figure that counts up to its value when its screen opens. The first load of the site and "reduce motion" show the value at once. */
export function Num({ to, end = "" }: { to: number; end?: string }) {
  const el = useRef<HTMLSpanElement>(null), first = useSyncExternalStore(never, () => false, () => true), text = (n: number) => `${n.toLocaleString("en-US")}${end}`, still = useRef(first);
  useLayoutEffect(() => {
    const node = el.current?.firstChild as Text | null; if (!node || still.current || !to || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = (n: number) => { node.data = `${n.toLocaleString("en-US")}${end}`; }, t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const p = Math.min(1, (t - t0) / 700); show(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(step); };
    show(0); raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); show(to); };
  }, [to, end]);
  return <span ref={el}>{text(to)}</span>;
}

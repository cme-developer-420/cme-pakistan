"use client";

import { useEffect } from "react";
import { warmUp } from "./actions";

/** Fires one background warm-up per tab every 2 minutes at most. Renders nothing, never blocks. */
export function WarmUp() {
  useEffect(() => {
    try {
      const last = Number(sessionStorage.getItem("cme-warm") ?? 0);
      if (Date.now() - last < 120_000) return;
      sessionStorage.setItem("cme-warm", String(Date.now()));
    } catch {
      /* storage blocked: still warm once for this page load */
    }
    warmUp().catch(() => {});
  }, []);
  return null;
}

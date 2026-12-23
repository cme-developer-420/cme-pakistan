"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const LIT = "a.card, .door, .pic-card, .topic-row, .choice-card, .block-tabs a, .quick a, .inside a, .saved-tiles a, .two-doors a, .shelf-card";

/**
 * Every link and search form answers the moment it is pressed: a line runs along the top, the pressed link is marked and the page that is
 * leaving steps back, until the next one is there. One listener for the whole site, so no link can be forgotten.
 */
export function NavPulse() {
  const path = `${usePathname()}?${useSearchParams()}`;
  useEffect(() => {
    const root = document.documentElement;
    const stop = () => { delete root.dataset.going; document.querySelectorAll("[data-going]").forEach((a) => a.removeAttribute("data-going")); };
    stop();
    let late = 0;
    const press = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a?.href || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const to = new URL(a.href);
      if (to.origin !== location.origin || (to.pathname === location.pathname && to.search === location.search)) return;
      go(a);
    };
    /** Plain search and filter forms. Forms with a server action show it on their own button. */
    const send = (e: SubmitEvent) => { const f = e.target as HTMLFormElement; if (!e.defaultPrevented && f.method === "get" && !f.getAttribute("action")?.startsWith("javascript")) go((e.submitter ?? f) as HTMLElement); };
    const go = (el: HTMLElement) => { stop(); el.dataset.going = ""; root.dataset.going = ""; clearTimeout(late); late = window.setTimeout(stop, 15000); }; // the page never came: do not run for ever
    // On the way up, so a click that something else has stopped ("Leave this exam?") never starts it.
    window.addEventListener("click", press); window.addEventListener("submit", send); window.addEventListener("pageshow", stop); // back from another site
    return () => { window.removeEventListener("click", press); window.removeEventListener("submit", send); window.removeEventListener("pageshow", stop); clearTimeout(late); };
  }, [path]);
  /** The light on a card under the mouse sits where the pointer is (see --lamp in feel.css). */
  useEffect(() => {
    if (!matchMedia("(hover: hover)").matches) return;
    const light = (e: PointerEvent) => {
      const c = (e.target as Element | null)?.closest?.<HTMLElement>(LIT); if (!c) return;
      const b = c.getBoundingClientRect(); c.style.setProperty("--x", `${Math.round(e.clientX - b.left)}px`); c.style.setProperty("--y", `${Math.round(e.clientY - b.top)}px`);
    };
    window.addEventListener("pointermove", light, { passive: true }); return () => window.removeEventListener("pointermove", light);
  }, []);
  return <div className="nav-pulse" aria-hidden="true" />;
}

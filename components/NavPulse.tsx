"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const LIT = "a.card, .door, .pic-card, .topic-row, .choice-card, .inside a, .shelf-card, .block-cover";
/** Screens that only read, so fetching one early changes nothing. Starting a quiz, opening a note or buying a plan is never on this list. */
const READS = /^\/(browse(\/[^/]+)?|qbank|notes|flashcards|mocks|ospe|bookmarks|analytics|planner(\/new)?|settings|contact|plans|quiz-builder|search|topic\/[^/]+|admin(\/(content(\/(mcqs|notes|mocks|flashcards|preview|removed))?|check|students|settings))?)?$/;
/** While questions or cards are being answered nothing is fetched early: it would be old by the time it is opened. */
const ANSWERING = /^\/(session|mock|flashcards\/study)\b/;

const MENUS = ".sidebar, .admin-hnav, .bottom-nav, .tabs";

/* The page the student has just chosen, from the press until it is on screen. Menus and tabs mark it at once. */
let target: string | null = null; const watching = new Set<() => void>();
const aim = (to: string | null) => { if (to !== target) { target = to; watching.forEach((f) => f()); } };
let stays = false, cameFrom = "";
/** The last link chose something inside the same screen (a tab, a month, a block): the page keeps its place instead of going back to the top. */
export const keepsPlace = () => stays;
export const useTarget = () => useSyncExternalStore((f) => { watching.add(f); return () => { watching.delete(f); }; }, () => target, () => null);

/**
 * Every link and search form answers the moment it is pressed: a line runs along the top and the pressed link is marked, until the next
 * page is there. The page that is open stays as it is meanwhile. One listener for the whole site, so no link can be forgotten.
 */
export function NavPulse() {
  const path = `${usePathname()}?${useSearchParams()}`, router = useRouter();
  useEffect(() => {
    const root = document.documentElement;
    const stop = () => { delete root.dataset.going; document.querySelectorAll("[data-going]").forEach((a) => a.removeAttribute("data-going")); aim(null); };
    stop();
    if (ANSWERING.test(cameFrom) && !ANSWERING.test(location.pathname)) router.refresh(); // answers were given: every page fetched before them shows old numbers
    cameFrom = location.pathname;
    let late = 0, dwell = 0, rest = 0;
    const urlOf = (a: HTMLAnchorElement | null | undefined) => {
      if (!a?.href || a.target === "_blank" || a.hasAttribute("download")) return null;
      const to = new URL(a.href); return to.origin !== location.origin || (to.pathname === location.pathname && to.search === location.search) ? null : to;
    };
    const press = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a"), to = e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ? null : urlOf(a);
      if (to) { stays = to.pathname === location.pathname && !!a!.closest("[data-stay]"); go(a!, to.pathname + to.search); }
    };
    /** Plain search and filter forms. Forms with a server action show it on their own button. */
    const send = (e: SubmitEvent) => { const f = e.target as HTMLFormElement; if (!e.defaultPrevented && f.method === "get" && !f.getAttribute("action")?.startsWith("javascript")) go((e.submitter ?? f) as HTMLElement, null); };
    const go = (el: HTMLElement, to: string | null) => { stop(); el.dataset.going = ""; root.dataset.going = ""; aim(to); clearTimeout(rest); rest = 0; clearTimeout(late); late = window.setTimeout(stop, 15000); }; // the page never came: do not run for ever
    /** The next page is asked for while the pointer rests on its link, or the finger goes down, so it is often ready at the click. */
    const warm = (a: HTMLAnchorElement | null | undefined) => { const to = urlOf(a); if (to && READS.test(to.pathname) && !ANSWERING.test(location.pathname)) router.prefetch(to.pathname + to.search, { kind: "full" }); };
    /** The places of a menu are few and likely, so they are ready before one is chosen. What is still fresh is not asked for again (staleTimes in next.config.ts). Next takes the last request first, so the top of the menu is asked for last. */
    const warmAll = (menu: Element) => { if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return; [...menu.querySelectorAll<HTMLAnchorElement>(menu.matches(".bottom-nav") ? ":scope > a" : "a")].reverse().forEach(warm); };
    const settled = window.setTimeout(() => { document.querySelectorAll(MENUS).forEach((m) => { if (m.getClientRects().length) warmAll(m); }); }, 900);
    /** Back at a menu after a while: the entry under the pointer goes first and alone, the others only if it is not pressed at once. */
    const later = (menu: Element | null | undefined) => { if (menu && !rest) rest = window.setTimeout(() => { rest = 0; warmAll(menu); }, 700); };
    const over = (e: PointerEvent) => { clearTimeout(dwell); const a = (e.target as Element | null)?.closest?.("a"); if (e.pointerType === "mouse") later((e.target as Element | null)?.closest?.(MENUS)); if (a && e.pointerType === "mouse") dwell = window.setTimeout(() => warm(a), 40); };
    const down = (e: PointerEvent) => { if (e.button) return; const el = e.target as Element | null; warm(el?.closest?.("a")); if (e.pointerType !== "mouse") later(el?.closest?.(".more") ?? document.querySelector(".bottom-nav")); };
    // On the way up, so a click that something else has stopped ("Leave this exam?") never starts it.
    window.addEventListener("click", press); window.addEventListener("submit", send); window.addEventListener("pageshow", stop); // back from another site
    window.addEventListener("pointerover", over, { passive: true }); window.addEventListener("pointerdown", down, { passive: true });
    return () => { window.removeEventListener("click", press); window.removeEventListener("submit", send); window.removeEventListener("pageshow", stop); window.removeEventListener("pointerover", over); window.removeEventListener("pointerdown", down); clearTimeout(late); clearTimeout(dwell); clearTimeout(settled); clearTimeout(rest); };
  }, [path, router]);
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

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/**
 * Asks before an open attempt is left, whichever way: a link, a form of the top bar (search, log out), the browser's Back
 * button. For closing or reloading the tab a site may only call up the browser's own question. `done` is set once the
 * attempt is handed in, so nothing is asked then. Back is caught with one extra history entry for the same address.
 */
export function useLeaveGuard(done: RefObject<boolean>, home: string) {
  const router = useRouter(), [asking, setAsking] = useState(false), next = useRef<() => void>(() => {}), leaving = useRef(false);

  useEffect(() => {
    const free = () => leaving.current || done.current, ask = (then: () => void) => { next.current = then; setAsking(true); };
    const hold = () => { if (!history.state?.cmeHold) history.pushState({ ...history.state, cmeHold: true }, ""); };
    hold();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!a || free() || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
      const to = new URL(a.href); if (to.origin === location.origin && to.pathname === location.pathname && to.search === location.search) return;
      e.preventDefault(); e.stopPropagation(); ask(() => (a.isConnected ? a.click() : router.push(a.href)));
    };
    const submit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement; if (free() || f.closest(".runner, .tutor-panel")) return;
      e.preventDefault(); e.stopPropagation(); ask(() => f.requestSubmit(e.submitter));
    };
    /** Back was pressed: still the same screen, one entry earlier. Nobody else hears of it unless the student really leaves. */
    const pop = (e: PopStateEvent) => {
      if (free() || history.state?.cmeHold) return;
      e.stopImmediatePropagation(); hold();
      ask(() => { history.go(-2); setTimeout(() => router.push(home), 700); }); // opened from a link outside: there is no earlier page of ours
    };
    const unload = (e: BeforeUnloadEvent) => { if (!free()) e.preventDefault(); };
    window.addEventListener("click", click, true); window.addEventListener("submit", submit, true); window.addEventListener("popstate", pop, true); window.addEventListener("beforeunload", unload);
    return () => { window.removeEventListener("click", click, true); window.removeEventListener("submit", submit, true); window.removeEventListener("popstate", pop, true); window.removeEventListener("beforeunload", unload); };
  }, [done, home, router]);

  return { asking, stay: useCallback(() => setAsking(false), []), leave: useCallback(() => { leaving.current = true; setAsking(false); next.current(); }, []) };
}

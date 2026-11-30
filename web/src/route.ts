import { useEffect, useState } from "react";

export type Route =
  | { screen: "invoices" }
  | { screen: "invoice"; id: string }
  | { screen: "items" }
  | { screen: "customers" }
  | { screen: "settings" };

/**
 * Hash routing, not paths. It behaves identically when the app is served by
 * the Worker and when it is loaded from a file inside the packaged Windows,
 * Linux and Android builds, where there is no server to rewrite a path.
 */
function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "items") return { screen: "items" };
  if (parts[0] === "customers") return { screen: "customers" };
  if (parts[0] === "settings") return { screen: "settings" };
  if (parts[0] === "invoices" && parts[1]) return { screen: "invoice", id: parts[1] };
  return { screen: "invoices" };
}

/**
 * A screen with unsaved work registers a guard. Leaving — a tab, a link, the
 * back button — then asks it first and only goes once it calls `proceed`.
 * Before this, tapping another tab threw a half-written invoice away.
 */
type Guard = (proceed: () => void) => void;
let guard: Guard | null = null;
let shownHash = globalThis.location.hash;

export function setLeaveGuard(next: Guard | null): void {
  guard = next;
}

function leaveTo(hash: string): void {
  const go = () => {
    guard = null;
    globalThis.location.hash = hash;
  };
  if (guard) guard(go);
  else go();
}

export function navigate(route: Route): void {
  const hash = route.screen === "invoice" ? `#/invoices/${route.id}` : `#/${route.screen}`;
  if (globalThis.location.hash !== hash) leaveTo(hash);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(globalThis.location.hash));
  useEffect(() => {
    const onChange = () => {
      const now = globalThis.location.hash;
      if (guard) {
        // The back button already moved the address: put it back, then ask.
        history.pushState(null, "", shownHash || "#/");
        leaveTo(now);
        return;
      }
      shownHash = now;
      setRoute(parseHash(now));
    };
    globalThis.addEventListener("hashchange", onChange);
    return () => globalThis.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

import { useSyncExternalStore } from "react";

/** The address after the #, so that the site runs from any folder and without a server. */
const read = () => window.location.hash.replace(/^#/, "") || "/";
const subscribe = (change: () => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};
export const usePath = () => useSyncExternalStore(subscribe, read, () => "/");
export const go = (path: string) => { window.location.hash = path; };

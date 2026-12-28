import { useEffect, useState } from "react";

/**
 * True while the media query matches. False on the server and on the first client render, so
 * markup that depends on it must be fine either way until the effect runs.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);

  return matches;
}

/** The redesign's "wide" step: dialogs become the right column, the page gets a side column */
export const WIDE_QUERY = "(min-width: 1600px)";

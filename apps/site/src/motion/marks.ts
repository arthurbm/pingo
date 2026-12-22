import type { Spot } from "./places.ts";

const MARKS = ["data-here", "data-comes", "data-was"] as const;

/**
 * Says in the page where he is, and where he has been. The styles of each scene
 * do the rest, so that going back undoes what he did.
 */
export const makeMarks = () => {
  let marked: readonly Spot[] = [];
  /** The last place that he got to, as far as the reader has not gone back. */
  let reached = -1;
  const clear = (spots: readonly Spot[]) => {
    for (const { element } of spots) {
      for (const mark of MARKS) {
        element.removeAttribute(mark);
      }
      element.style.transform = "";
    }
  };
  return {
    clear: () => clear(marked),
    set: (spots: readonly Spot[], here: Spot | undefined, isThere: boolean) => {
      if (spots !== marked) {
        // The other layout may not have the same places.
        clear(marked.filter(({ element }) => !has(spots, element)));
        marked = spots;
      }
      const now = here ? spots.indexOf(here) : -1;
      // What he only passes over on his way counts when he lands.
      reached = isThere ? now : Math.min(reached, now - 1);
      for (const [index, { element }] of spots.entries()) {
        element.toggleAttribute("data-here", isThere && index === now);
        element.toggleAttribute("data-comes", !isThere && index === now);
        element.toggleAttribute("data-was", index <= reached);
      }
    },
  };
};

const has = (spots: readonly Spot[], element: HTMLElement) =>
  spots.some((spot) => spot.element === element);

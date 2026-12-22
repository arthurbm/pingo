import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";

/** The text crosses the day with him, and the line keeps his way. */
export const off = ({ here, isWide, page }: Crew): Act => {
  const [passed] = all(page, "[data-passed]");
  const isAcross = isWide();
  const draw = () => {
    const spot = here()?.spot;
    if (passed && spot?.name === "day") {
      const part = spot.through();
      passed.style.transform = isAcross ? `scaleX(${part})` : `scaleY(${part})`;
    }
  };
  return {
    onLand: draw,
    onLeave: (from, to) => {
      // Whoever goes back finds the day at its beginning.
      if (passed && (from?.name === "day" || to.name === "day")) {
        const isDone = to.from > (from?.from ?? 0) && from?.name === "day";
        const axis = isAcross ? "scaleX" : "scaleY";
        passed.style.transform = `${axis}(${isDone ? 1 : 0})`;
      }
      return false;
    },
    onScroll: draw,
    stop: () => {
      passed?.removeAttribute("style");
    },
  };
};

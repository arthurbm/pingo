import { stayPut } from "./top-bar.ts";

/** Something that is being read, and how far down the screen it begins. */
interface Kept {
  readonly node: Element;
  readonly part: number;
}

/** A scroll has ended when nothing came for this long. */
const STILL_MILLIS = 160;

/**
 * What the visitor is reading, and where it is on the screen. The words that
 * come back are only there while the page moves, and what they say is the name
 * right after them.
 */
export const reading = (): Kept | undefined => {
  if (scrollY === 0) {
    return;
  }
  const line = innerHeight * 0.4;
  const echo = document.querySelector("[data-echo]")?.getBoundingClientRect();
  const name = document.querySelector("[data-echo] + .poster");
  if (echo && name && echo.top < line && echo.bottom > line) {
    return { node: name, part: 0.1 };
  }
  const parts = document.querySelectorAll(
    "main h1, main h2, main h3, main p, main form, main dl > div"
  );
  const [nearest] = [...parts]
    .filter((node) => node.getClientRects().length > 0)
    .filter((node) => !node.closest("[data-echo], [data-stage]"))
    .map((node) => {
      const { bottom, top } = node.getBoundingClientRect();
      const isAcross = top <= line && bottom >= line;
      const near = Math.min(Math.abs(top - line), Math.abs(bottom - line));
      return { distance: isAcross ? 0 : near, node, part: top / innerHeight };
    })
    .sort((one, other) => one.distance - other.distance);
  return nearest;
};

/** Puts it back where it was, after the page around it changed. */
export const goBackTo = (read: Kept | undefined) => {
  if (read) {
    const { top } = read.node.getBoundingClientRect();
    scrollBy({ behavior: "instant", top: top - read.part * innerHeight });
    stayPut();
  }
};

/**
 * A screen that turns, or a window that gets another width, moves every text
 * of the page. The reader stays with the one they were reading.
 */
let width = innerWidth;
let kept: Kept | undefined;
let ends: number | undefined;
addEventListener(
  "scroll",
  () => {
    clearTimeout(ends);
    ends = window.setTimeout(() => {
      kept = reading();
    }, STILL_MILLIS);
  },
  { passive: true }
);
addEventListener("resize", () => {
  // The bar of a phone, or its keyboard, only changes the height.
  if (innerWidth !== width) {
    width = innerWidth;
    clearTimeout(ends);
    goBackTo(kept);
  }
});

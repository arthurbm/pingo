import { stayPut } from "./top-bar.ts";

/** Something that is being read, and how far down the screen it begins. */
interface Kept {
  readonly node: Element;
  readonly part: number;
}

/** A scroll has ended when nothing came for this long. */
const STILL_MILLIS = 160;
/** How far down the screen people read, more or less. */
const LINE = 0.4;

/**
 * What the visitor is reading, and where it is on the screen. The words that
 * come back are only there while the page moves, and what they say is the name
 * right after them.
 */
export const reading = (): Kept | undefined => {
  if (scrollY === 0) {
    return;
  }
  const line = innerHeight * LINE;
  const echo = document.querySelector("[data-echo]")?.getBoundingClientRect();
  const name = document.querySelector("[data-echo] + .poster");
  if (echo && name && echo.top < line && echo.bottom > line) {
    return { node: name, part: 0.1 };
  }
  const parts = document.querySelectorAll(
    "main h1, main h2, main h3, main p, main .word, main form, main dl > div"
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

/** Where a scene is in the page. */
interface Scene {
  readonly height: number;
  readonly node: Element;
  readonly top: number;
}
/** More than this, in screens, and what they read is another thing by now. */
const STALE = 0.15;

/**
 * A screen that turns, or a window that gets another width, moves every text
 * of the page. The reader stays with the one they were reading, or, in the
 * middle of a scroll, with the part of the scene that they had reached. By then
 * the page is another one, so both are known from before.
 */
let width = innerWidth;
let kept: Kept | undefined;
let keptAt = 0;
let last = scrollY;
let ends: number | undefined;
let scenes: readonly Scene[] = [];

const measure = () => {
  scenes = [...document.querySelectorAll("[data-scene]")].map((node) => {
    const { height, top } = node.getBoundingClientRect();
    return { height, node, top: top + scrollY };
  });
};
const page = document.querySelector("main");
if (page) {
  new ResizeObserver(measure).observe(page);
}

/** Goes to the same part of the scene that was at the reading line. */
const goBackToScene = (line: number) => {
  const scene = scenes.findLast(({ top }) => top <= line);
  if (scene) {
    const part = Math.min(1, (line - scene.top) / scene.height);
    const { height, top } = scene.node.getBoundingClientRect();
    scrollBy({
      behavior: "instant",
      top: top + height * part - innerHeight * LINE,
    });
    stayPut();
  }
};

addEventListener(
  "scroll",
  () => {
    // A page that got another size may scroll before it says so.
    if (innerWidth === width) {
      last = scrollY;
    }
    clearTimeout(ends);
    ends = window.setTimeout(() => {
      kept = reading();
      keptAt = scrollY;
    }, STILL_MILLIS);
  },
  { passive: true }
);
let tall = innerHeight;
addEventListener("resize", () => {
  // The bar of a phone, or its keyboard, only changes the height.
  if (innerWidth !== width) {
    width = innerWidth;
    clearTimeout(ends);
    if (last > 0) {
      if (kept && Math.abs(last - keptAt) < tall * STALE) {
        goBackTo(kept);
      } else {
        kept = undefined;
        goBackToScene(last + tall * LINE);
      }
      keptAt = scrollY;
      last = scrollY;
    }
  }
  tall = innerHeight;
});

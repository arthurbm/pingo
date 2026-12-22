import type { Gesture } from "@pingo/mascot";
import type { Place, Trip } from "./actor.ts";
import type { Point } from "./path.ts";
import { clamp } from "./path.ts";

/** What Pingo does in each place of the story, by the name of its `Spot`. */
interface Role extends Trip {
  /** Something he does for as long as he is there. */
  readonly holds?: Gesture;
  /** What he looks at, inside the same scene. */
  readonly looks?: string;
  /** Something he does once, as he lands. */
  readonly plays?: Gesture;
  /** Keeps a secret, with a finger on his lips. */
  readonly secret?: boolean;
}

export const roles: Readonly<Record<string, Role>> = {
  "dropped-1": { looks: ".fallen li:nth-child(1) p" },
  "dropped-2": { looks: ".fallen li:nth-child(2) p" },
  "dropped-3": { looks: ".fallen li:nth-child(3) p" },
  "dropped-4": { looks: ".fallen li:nth-child(4) p" },
  "dropped-5": { looks: ".fallen li:nth-child(5) p" },
  "dropped-6": { looks: ".fallen li:nth-child(6) p" },
  "dropped-7": { looks: ".fallen li:nth-child(7) p" },
  "inside-1": { looks: ".made dl > div:nth-child(1) dd" },
  "inside-2": { looks: ".made dl > div:nth-child(2) dd" },
  "inside-3": { looks: ".made dl > div:nth-child(3) dd" },
  "inside-4": { looks: ".made dl > div:nth-child(4) dd", plays: "working" },
  day: { looks: ".day li:nth-child(3)" },
  dig: { looks: ".wanted" },
  dropped: { looks: ".fallen li:nth-child(7)", plays: "blocked" },
  find: { looks: ".found .paper" },
  folders: { looks: ".folders li:nth-child(6)" },
  go: { looks: "[data-main-button]", loops: 2, seconds: 2.4 },
  here: { looks: ".phone" },
  home: { looks: ".notes", plays: "saved" },
  idea: { looks: '.letter[data-at="4"], .letter[data-at="3"]' },
  kept: { plays: "writing" },
  lost: { holds: "look" },
  maker: { looks: ".maker a" },
  name: { loops: 1, plays: "done", seconds: 1.5 },
  nap: { holds: "nap" },
  off: { holds: "nap", loops: 1 },
  pile: { looks: ".slips" },
  place: { secret: true },
  same: { looks: ".sheets .paper" },
  signal: { holds: "waiting" },
  steps: { looks: ".fading li:nth-child(4)" },
  there: { looks: ".screen .paper" },
  work: { looks: ".notes" },
};

/** How low on the screen a place is when he leaves for it. */
const CALL = 0.76;
/** As low as it can be and still be seen when he is on his way. */
const EDGE = 0.97;
/** How much scroll it takes him to go along with something, in screens. */
const RIDE = 0.36;

export interface Spot extends Place {
  readonly element: HTMLElement;
  /** From this scroll on, he belongs here. */
  readonly from: number;
  readonly name: string;
  readonly scene: HTMLElement;
  /** How far along he is where the place moves, from 0 to 1. */
  readonly through: () => number;
}

export interface Box {
  readonly height: number;
  readonly left: number;
  readonly stays: Place["stays"];
  readonly top: number;
  readonly width: number;
}

/** The box of an element in the page, before anything turns or moves it. */
export const boxOf = (element: HTMLElement, page: HTMLElement): Box => {
  let left = 0;
  let top = 0;
  let stays: Place["stays"] = null;
  for (
    let node: HTMLElement | null = element;
    node && node !== page;
    node = node.offsetParent as HTMLElement | null
  ) {
    const holder = node.parentElement;
    if (node.dataset.stays !== undefined && holder) {
      // It slides inside of its holder, and began at the top of it.
      const { top: from } = boxOf(holder, page);
      stays = { from, length: holder.offsetHeight };
      top += from;
      left += node.offsetLeft;
      break;
    }
    left += node.offsetLeft;
    top += node.offsetTop;
    const parent = node.offsetParent;
    if (parent && parent !== page) {
      left += parent.clientLeft;
      top += parent.clientTop;
    }
  }
  return {
    height: element.offsetHeight,
    left,
    stays,
    top,
    width: element.offsetWidth,
  };
};

/** The feet of whoever stands in a square place. */
const feetOf = (box: Box): Point => ({
  x: box.left + box.width / 2,
  y: box.top + box.height * 0.92,
});

/**
 * Reads from the page every place where Pingo can be, in the order of the
 * story, and from what scroll on he belongs to each. Nothing else decides it,
 * so any scroll has one right answer.
 */
export const readSpots = (
  page: HTMLElement,
  screen: { readonly height: number; readonly scroll: () => number }
): readonly Spot[] => {
  const { height } = screen;
  const longest = document.documentElement.scrollHeight - height;
  const spots: Spot[] = [];
  const all = [...page.querySelectorAll<HTMLElement>("[data-spot]")].filter(
    (element) => element.getClientRects().length > 0
  );
  const echoes = all.filter(({ dataset }) =>
    dataset.spot?.startsWith("echo-")
  ).length;
  let echo = 0;
  let last = Number.NEGATIVE_INFINITY;
  let lastTop = Number.NEGATIVE_INFINITY;

  for (const [index, element] of all.entries()) {
    const name = element.dataset.spot ?? "";
    const box = boxOf(element, page);
    const feet = feetOf(box);
    const { stays } = box;
    let from = feet.y - height * CALL;
    if (stays) {
      const slides = stays.length - height;
      from = stays.from + slides * echoPart(echo, echoes);
      echo += 1;
    } else {
      // The last one is about to leave by the top, so this one goes earlier.
      from = Math.min(
        from,
        Math.max(lastTop - height * 0.03, feet.y - height * EDGE)
      );
    }
    if (index === 0) {
      from = Number.NEGATIVE_INFINITY;
    } else {
      from = Math.max(from, last + 1);
      if (index === all.length - 1) {
        from = Math.min(from, longest - 2);
      }
    }
    last = from;
    lastTop = stays ? stays.from + stays.length - height : box.top;

    const end = page.querySelector<HTMLElement>(`[data-spot-end="${name}"]`);
    const to = end ? feetOf(boxOf(end, page)) : undefined;
    const begins = from + height * 0.16;
    const ends = begins + height * RIDE;
    if (to) {
      // Nobody calls him away before he gets to the end of the way.
      last = ends + height * 0.06;
    }
    const through = () =>
      to ? clamp((screen.scroll() - begins) / (ends - begins)) : 0;
    const halo = element.querySelector<HTMLElement>("[data-halo], .halo");
    spots.push({
      at: () => {
        if (to) {
          const part = through();
          return {
            x: feet.x + (to.x - feet.x) * part,
            y: feet.y + (to.y - feet.y) * part,
          };
        }
        const slid = stays
          ? clamp(screen.scroll() - stays.from, 0, stays.length - height)
          : 0;
        return { x: feet.x, y: feet.y + slid };
      },
      element,
      from,
      glow: halo?.offsetWidth || box.width * 3.4,
      moves: to !== undefined,
      name,
      scene: element.closest<HTMLElement>("[data-scene]") ?? page,
      size: box.width,
      stays,
      through,
    });
  }
  return spots;
};

/** The words come back slowly at first, and time is left to see them whole. */
export const echoPart = (index: number, count: number) =>
  0.02 + (0.76 * index) / Math.max(1, count - 1);

export const spotAt = (spots: readonly Spot[], scroll: number) =>
  spots.findLast(({ from }) => from <= scroll) ?? spots[0];

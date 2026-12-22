import type { Gesture } from "@pingo/mascot";
import type { Place, Trip } from "./actor.ts";
import type { Point } from "./path.ts";
import { clamp } from "./path.ts";

/** The last flight: a loop in the first light, where there is no text. */
export const LAST_FLIGHT = {
  narrow: [
    { at: 0.14, x: 0.66, y: 0.3 },
    { at: 0.3, x: 0.26, y: 0.46 },
    { at: 0.44, x: 0.52, y: 0.62 },
    { at: 0.57, x: 0.78, y: 0.46 },
    { at: 0.7, x: 0.5, y: 0.34 },
    { at: 0.83, x: 0.44, y: 0.5 },
  ],
  wide: [
    { at: 0.14, x: 0.56, y: 0.16 },
    { at: 0.3, x: 0.72, y: 0.4 },
    { at: 0.43, x: 0.88, y: 0.24 },
    { at: 0.56, x: 0.72, y: 0.13 },
    { at: 0.69, x: 0.58, y: 0.3 },
    { at: 0.83, x: 0.7, y: 0.32 },
  ],
} as const;

/** What Pingo does in each place of the story, by the name of its `Spot`. */
export interface Role extends Trip {
  /** How low on the screen the place is when he leaves for it. */
  readonly calls?: number;
  /** Something he does for as long as he is there. */
  readonly holds?: Gesture;
  /** What he looks at, inside the same scene. */
  readonly looks?: string;
  /** Something he does once, as he lands. */
  readonly plays?: Gesture;
  /** For how long he is there at least, in seconds, while it can be seen. */
  readonly rests?: number;
  /** Keeps a secret, with a finger on his lips. */
  readonly secret?: boolean;
  /** For how much scroll he is not called away, in screens. */
  readonly stays?: number;
}

const roles = {
  "dropped-1": { looks: "[data-gag]", stays: 0.2 },
  "dropped-3": { looks: ".fallen li:nth-child(3) p" },
  "dropped-5": { looks: ".fallen li:nth-child(5) p" },
  "dropped-7": { looks: ".fallen li:nth-child(7) p" },
  "inside-1": { looks: ".made dl > div:nth-child(1) dd" },
  "inside-4": { looks: ".made dl > div:nth-child(4) dd", plays: "working" },
  day: { looks: ".day li:nth-child(3)" },
  dig: { looks: ".wanted", stays: 0.28 },
  dropped: { looks: ".fallen li:nth-child(7)", plays: "blocked" },
  find: { looks: ".found .paper" },
  folders: { looks: ".folders li:nth-child(6)" },
  go: { calls: 0.97, looks: "[data-main-button]", seconds: 2.7 },
  here: { looks: ".phone", stays: 0.45 },
  home: { looks: ".notes", plays: "saved" },
  idea: { looks: '.letter[data-at="4"], .letter[data-at="3"]' },
  kept: { holds: "writing" },
  lost: { holds: "look" },
  maker: { looks: ".maker a" },
  name: {
    calls: 0.95,
    loops: 1,
    plays: "done",
    rests: 0.55,
    seconds: 1,
    stays: 0.6,
  },
  nap: { holds: "nap", stays: 0.4 },
  off: { holds: "nap", loops: 1, stays: 0.42 },
  pile: { looks: ".slips", stays: 0.45 },
  place: { secret: true },
  same: { looks: ".sheets .paper", stays: 0.3 },
  steps: { holds: "look" },
  there: { looks: ".screen .paper", plays: "done", rests: 0.15, stays: 0.2 },
  tug: { looks: ".pile-word" },
  work: { looks: ".notes" },
} as const satisfies Readonly<Record<string, Role>>;

/** Every place of the story. A name that is not here does not compile. */
export type SpotName = keyof typeof roles | `echo-${number}`;

const isRole = (name: string): name is keyof typeof roles =>
  Object.hasOwn(roles, name);
export const isEcho = (name: SpotName) => name.startsWith("echo-");
export const roleOf = (name: SpotName | undefined): Role =>
  name && isRole(name) ? roles[name] : {};

/** How low on the screen a place is when he leaves for it. */
const CALL = 0.72;
/** As low as it can be and still be seen when he is on his way. */
const EDGE = 0.97;
/** How much scroll it takes him to go along with something, in screens. */
const RIDE = 0.36;

export interface Spot extends Place {
  readonly element: HTMLElement;
  /** From this scroll on, he belongs here. */
  readonly from: number;
  readonly name: SpotName;
  readonly scene: HTMLElement;
  /** Where he is before the place moves. */
  readonly start: Point;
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

/** The feet of whoever stands in a place, a little over its lower edge. */
const feetOf = (box: Box): Point => ({
  x: box.left + box.width / 2,
  y: box.top + box.height - box.width * 0.08,
});

/** What is written at an angle also holds him at an angle. */
const tilted = (feet: Point, element: HTMLElement, page: HTMLElement) => {
  const holder = element.closest<HTMLElement>("[data-tilted]");
  const { rotate = "none", transformOrigin = "0 0" } = holder
    ? getComputedStyle(holder)
    : {};
  const angle = (Number.parseFloat(rotate) * Math.PI) / 180;
  if (!(holder && angle)) {
    return feet;
  }
  const [left = 0, top = 0] = transformOrigin.split(" ").map(Number.parseFloat);
  const box = boxOf(holder, page);
  const x = feet.x - box.left - left;
  const y = feet.y - box.top - top;
  return {
    x: box.left + left + x * Math.cos(angle) - y * Math.sin(angle),
    y: box.top + top + x * Math.sin(angle) + y * Math.cos(angle),
  };
};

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
  const nameOf = (element: HTMLElement | undefined) =>
    element?.dataset.spot as SpotName | undefined;
  const all = [...page.querySelectorAll<HTMLElement>("[data-spot]")].filter(
    (element) =>
      element.getClientRects().length > 0 &&
      // A letter with a common dot has no place for him.
      !element.querySelector(".dot:not([hidden])")?.getClientRects().length
  );
  const echoes = all.filter((element) =>
    isEcho(nameOf(element) ?? "idea")
  ).length;
  let echo = 0;
  let last = Number.NEGATIVE_INFINITY;
  let lastTop = Number.NEGATIVE_INFINITY;

  for (const [index, element] of all.entries()) {
    const name = nameOf(element) ?? "idea";
    const box = boxOf(element, page);
    const feet = tilted(feetOf(box), element, page);
    const { stays } = box;
    let from = feet.y - height * (roleOf(name).calls ?? CALL);
    // The first word calls him as it comes up, and the others in their turn.
    const isInTurn = stays !== null && echo > 0;
    if (stays && isInTurn) {
      const slides = stays.length - height;
      from = stays.from + slides * echoPart(echo, echoes);
    } else {
      // The last one is about to leave by the top, so this one goes earlier.
      from = Math.min(
        from,
        Math.max(lastTop - height * 0.03, feet.y - height * EDGE)
      );
    }
    const stayed = roleOf(nameOf(all[index - 1])).stays ?? 0;
    if (index === 0) {
      from = Number.NEGATIVE_INFINITY;
    } else {
      // He is held for as long as the last place can be seen.
      const held = Math.min(last + stayed * height, lastTop - height * 0.1);
      from = Math.max(from, last + 1, held);
      if (index === all.length - 1) {
        from = Math.min(from, longest - 2);
      }
    }
    echo += stays ? 1 : 0;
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
      start: feet,
      stays,
      through,
    });
  }
  return spots;
};

/** The words come back slowly at first, and time is left to see them whole. */
export const echoPart = (index: number, count: number) =>
  0.03 + (0.76 * (index - 1)) / Math.max(1, count - 2);

export const spotAt = (spots: readonly Spot[], scroll: number) =>
  spots.findLast(({ from }) => from <= scroll) ?? spots[0];

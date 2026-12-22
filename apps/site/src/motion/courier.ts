import { gsap } from "gsap";
import type { Crew } from "./act.ts";
import type { Point } from "./path.ts";
import { clamp, mix, smooth } from "./path.ts";
import type { Stop } from "./route.ts";
import { routeAt } from "./route.ts";

/** The outline of the plane inside its box, starting at the tail. */
const PLANE = "polygon(0% 47.2%, 100% 0%, 60.3% 100%, 37.5% 66.3%)";
const SHEET = "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)";
/** Its box, and where Pingo sits in it, in units of the drawing. */
const BOX = { height: 89, width: 136 };
const SEAT = { size: 74 / 136, x: 55 / 136 - 0.5, y: 39 / 136 - 89 / 136 / 2 };
/** The plane is drawn flying a little upwards. */
const NOSE = -20;
const WING = { room: 84, x: 25, y: 47.5 };
const FOLD_SECONDS = 0.5;
const UNFOLD_MILLIS = 420;
const LONGEST = 22;
/** A frame that took longer than this was late. */
const SLOW_SECONDS = 1 / 38;
const TOO_LATE = 7;
/** As wide as his face is painted for the trip, in points of the screen. */
const FINE_PIXELS = 300;
const LOOSE_END = /[\s\p{P}]+$/u;

interface Box extends Point {
  readonly height: number;
  readonly width: number;
}

/** Where a way goes: across the screen, and how large it gets there. */
interface Pass {
  readonly at: number;
  readonly size: number;
  /** In parts of the screen. */
  readonly x: number;
  readonly y: number;
}

/** No two trips in a row are the same. */
const WAYS: Readonly<Record<"narrow" | "wide", readonly (readonly Pass[])[]>> =
  {
    narrow: [
      [
        { at: 0.16, size: 0.5, x: 0.3, y: 0.2 },
        { at: 0.5, size: 1, x: 0.5, y: 0.42 },
        { at: 0.62, size: 0.98, x: 0.62, y: 0.46 },
        { at: 0.84, size: 0.4, x: 0.72, y: 0.36 },
      ],
      [
        { at: 0.18, size: 0.42, x: 0.74, y: 0.3 },
        { at: 0.32, size: 0.5, x: 0.5, y: 0.12 },
        { at: 0.44, size: 0.7, x: 0.22, y: 0.3 },
        { at: 0.62, size: 1, x: 0.52, y: 0.46 },
        { at: 0.84, size: 0.4, x: 0.76, y: 0.34 },
      ],
      [
        { at: 0.2, size: 0.6, x: 0.2, y: 0.5 },
        { at: 0.5, size: 1, x: 0.48, y: 0.5 },
        { at: 0.62, size: 0.94, x: 0.6, y: 0.4 },
        { at: 0.82, size: 0.36, x: 0.7, y: 0.22 },
      ],
    ],
    wide: [
      [
        { at: 0.18, size: 0.42, x: 0.2, y: 0.24 },
        { at: 0.48, size: 0.98, x: 0.44, y: 0.54 },
        { at: 0.62, size: 1, x: 0.54, y: 0.52 },
        { at: 0.84, size: 0.38, x: 0.8, y: 0.2 },
      ],
      [
        { at: 0.2, size: 0.4, x: 0.4, y: 0.6 },
        { at: 0.33, size: 0.44, x: 0.55, y: 0.26 },
        { at: 0.44, size: 0.6, x: 0.32, y: 0.2 },
        { at: 0.6, size: 1, x: 0.46, y: 0.5 },
        { at: 0.84, size: 0.42, x: 0.78, y: 0.26 },
      ],
      [
        { at: 0.18, size: 0.3, x: 0.3, y: 0.1 },
        { at: 0.36, size: 0.5, x: 0.62, y: 0.16 },
        { at: 0.46, size: 0.78, x: 0.5, y: 0.52 },
        { at: 0.6, size: 1, x: 0.5, y: 0.52 },
        { at: 0.84, size: 0.4, x: 0.82, y: 0.3 },
      ],
    ],
  };

/**
 * The first words, whole letters only, whatever the script or the emoji.
 * `fits` says whether a line has room, because an emoji is wider than an "i".
 */
const shortly = (text: string, fits: (line: string) => boolean) => {
  // A long one has no more to show, and segmenting it would take its time.
  const line = text.trim().slice(0, 400).replaceAll(/\s+/gu, " ");
  const letters = [...new Intl.Segmenter().segment(line)].map(
    ({ segment }) => segment
  );
  if (letters.length <= LONGEST && fits(line)) {
    return line;
  }
  let length = Math.min(LONGEST, letters.length - 1);
  while (length > 3 && !fits(`${letters.slice(0, length).join("")}…`)) {
    length -= 1;
  }
  const start = letters.slice(0, length).join("");
  const word = start.lastIndexOf(" ");
  const whole = word > start.length / 2 ? start.slice(0, word) : start;
  return `${whole.replace(LOOSE_END, "") || start}…`;
};

const turnOf = (from: number, to: number) =>
  ((((to - from) % 360) + 540) % 360) - 180;

/** Turns the plane a little more to where it goes. */
const steer = (angle: number, speed: Point, gone: number) => {
  if (Math.hypot(speed.x, speed.y) <= 0.6) {
    return angle;
  }
  // Never on its back: the words have to be read as they pass.
  const nose = (Math.atan2(speed.y, speed.x) * 180) / Math.PI - NOSE;
  const isBack = Math.abs(turnOf(0, nose)) > 115;
  const heading = isBack ? -12 : clamp(turnOf(0, nose), -44, 30);
  // It leaves flat and arrives flat, and in between it follows its nose.
  const free = smooth(gone / 0.1) * smooth((1 - gone) / 0.14);
  const turned = angle + (heading - angle) * 0.1 * free;
  return turned - turned * 0.14 * (1 - free);
};

/** Where his feet are, in a plane of this size and at this angle. */
const seatOf = (
  { size, x, y }: Point & { readonly size: number },
  angle: number
): Point => {
  const turn = (angle * Math.PI) / 180;
  return {
    x: x + size * (SEAT.x * Math.cos(turn) - SEAT.y * Math.sin(turn)),
    y: y + size * (SEAT.x * Math.sin(turn) + SEAT.y * Math.cos(turn)),
  };
};

/** Folds a sheet into a plane, and Pingo flies it to the other device. */
export const makeCourier = ({
  actor,
  face,
  height,
  page,
  part,
  scroll,
}: Crew) => {
  const all = part("courier");
  const sheet = part("sheet");
  const glider = part("glider");
  const wing = part("wing");
  let trips = 0;
  let trip: gsap.core.Tween | undefined;
  let finish: (() => void) | undefined;

  const boxOf = (element: Element): Box => {
    const box = element.getBoundingClientRect();
    return {
      height: box.height,
      width: box.width,
      x: box.left + box.width / 2,
      y: box.top + box.height / 2 + scroll(),
    };
  };

  /** Lays the sheet over a paper of the page, with the same letters. */
  const layOver = (paper: HTMLElement, letters: Element, text: string) => {
    const box = boxOf(paper);
    const { fontSize, lineHeight } = getComputedStyle(letters);
    const { padding } = getComputedStyle(paper);
    sheet.textContent = text;
    Object.assign(sheet.style, {
      fontSize,
      height: `${paper.offsetHeight}px`,
      lineHeight,
      padding,
      width: `${paper.offsetWidth}px`,
    });
    return box;
  };
  const sheetAt = ({ x, y }: Point, wide = 1, tall = wide, turn = 0) =>
    `translate(${x - sheet.offsetWidth / 2}px, ${y - sheet.offsetHeight / 2}px) rotate(${turn}deg) scale(${wide}, ${tall})`;

  const cancel = () => {
    trip?.kill();
    trip = undefined;
    for (const node of [sheet, glider]) {
      for (const animation of node.getAnimations()) {
        animation.cancel();
      }
    }
    all.hidden = true;
    face.freeze(false);
    finish?.();
    finish = undefined;
  };

  /** The visitor is somewhere else already, so the plane flies off alone. */
  const letGo = () => {
    if (!trip?.isActive()) {
      cancel();
      return;
    }
    trip.kill();
    trip = undefined;
    face.freeze(false);
    const end = finish;
    finish = undefined;
    end?.();
    const { transform } = glider.style;
    const gone = glider.animate(
      [
        { opacity: 1, transform },
        {
          opacity: 0,
          transform: `translate(46vw, -34vh) ${transform} scale(0.4)`,
        },
      ],
      { duration: 520, easing: "cubic-bezier(0.4, 0, 0.9, 0.7)", fill: "both" }
    );
    gone.onfinish = () => {
      if (!finish) {
        cancel();
      }
    };
  };

  const send = (
    text: string,
    {
      from,
      isWide,
      onArrive,
      onEnd,
      onLeave,
      to,
    }: {
      readonly from: { readonly letters: Element; readonly paper: HTMLElement };
      readonly isWide: boolean;
      /** The plane is there, and the sheet begins to open. */
      readonly onArrive: () => void;
      /** Whatever happened, the trip is over. */
      readonly onEnd: () => void;
      /** The text is on the sheet now, and no longer where it was. */
      readonly onLeave: () => void;
      readonly to: { readonly letters: Element; readonly paper: HTMLElement };
    }
  ) => {
    cancel();
    finish = onEnd;
    all.hidden = false;
    const ways = WAYS[isWide ? "wide" : "narrow"];
    const way = ways[trips % ways.length] ?? [];
    const flight = trips === 0 ? 2.3 : 2;
    trips += 1;

    const start = layOver(from.paper, from.letters, text);
    const width = page.clientWidth;
    const largest = isWide
      ? Math.min(width * 0.54, height() * 0.86)
      : Math.min(width * 1.04, height() * 0.8);
    const small = {
      from: Math.min(start.width * 0.8, largest * 0.55),
      to: Math.min(boxOf(to.paper).width * 0.62, largest * 0.5),
    };
    // He is painted again at every frame, and he passes by fast. A slower phone
    // paints fewer points and shows them larger.
    actor.prepare(
      Math.max(FINE_PIXELS / devicePixelRatio, (largest * SEAT.size) / 1.9)
    );
    glider.style.width = `${largest}px`;
    glider.style.opacity = "0";
    wing.removeAttribute("transform");
    const lengthOf = (line: string) => {
      wing.textContent = line;
      return (wing as unknown as SVGTextElement).getComputedTextLength();
    };
    const long = lengthOf(
      shortly(text, (line) => lengthOf(line) < WING.room * 1.35)
    );
    const fits = Math.min(1.25, WING.room / Math.max(1, long));
    wing.setAttribute(
      "transform",
      `translate(${174 + WING.x} ${57 + WING.y}) rotate(-17.2) skewX(-8) scale(${fits})`
    );

    // The sheet lifts, and its corners go to the corners of the plane.
    const tall = (small.from * BOX.height) / BOX.width;
    sheet.style.opacity = "";
    sheet.animate(
      [
        {
          backgroundColor: "var(--drop-gleam)",
          clipPath: SHEET,
          easing: "ease-out",
          transform: sheetAt(start),
        },
        {
          clipPath: SHEET,
          easing: "cubic-bezier(0.6, 0, 0.3, 1)",
          offset: 0.24,
          transform: sheetAt({ x: start.x, y: start.y - 14 }, 1.03, 1.03, -2.5),
        },
        {
          backgroundColor: "var(--drop-top)",
          clipPath: PLANE,
          transform: sheetAt(
            { x: start.x, y: start.y - 26 },
            small.from / from.paper.offsetWidth,
            tall / from.paper.offsetHeight
          ),
        },
      ],
      { duration: FOLD_SECONDS * 1000, fill: "both" }
    );

    onLeave();
    const boarding = actor.point;
    const seated = actor.size;
    let last = { x: start.x, y: start.y - 26 };
    let angle = 0;
    let hasLeft = false;
    let late = 0;
    const clock = { time: 0 };
    const total = FOLD_SECONDS + flight;

    const land = () => {
      const end = layOver(to.paper, to.letters, text);
      const flat = (small.to * BOX.height) / BOX.width;
      sheet.style.opacity = "";
      glider.style.opacity = "0";
      face.freeze(false);
      onArrive();
      const opening = sheet.animate(
        [
          {
            clipPath: PLANE,
            transform: sheetAt(
              end,
              small.to / to.paper.offsetWidth,
              flat / to.paper.offsetHeight,
              angle
            ),
          },
          {
            clipPath: SHEET,
            offset: 0.72,
            transform: sheetAt(end, 1.05, 0.97, 1),
          },
          { clipPath: SHEET, transform: sheetAt(end) },
        ],
        {
          duration: UNFOLD_MILLIS,
          easing: "cubic-bezier(0.3, 0.7, 0.3, 1)",
          fill: "both",
        }
      );
      opening.onfinish = cancel;
    };

    /** The plane and its pilot, at a moment of the trip. */
    const fly = () => {
      const seconds = gsap.ticker.deltaRatio(60) / 60;
      late += seconds > SLOW_SECONDS ? 1 : 0;
      if (late === TOO_LATE) {
        face.freeze(true);
      }
      const gone = clamp((clock.time - FOLD_SECONDS) / flight);
      const end = boxOf(to.paper);
      const top = scroll();
      // Whoever scrolls on has seen enough, and he hurries.
      const isLeft = end.y < top + height() * 0.3;
      trip?.timeScale(isLeft ? 1.9 : 1);
      const stops: Stop[] = [
        {
          at: 0,
          size: small.from,
          x: start.x,
          // Where the page goes along, it comes in from the edge.
          y: Math.max(start.y - 26, top - small.from * 0.4),
        },
        ...way.map(({ at, size, x, y }) => ({
          at,
          size: size * largest,
          x: x * width,
          y: top + y * height(),
        })),
        { at: 1, size: small.to, x: end.x, y: end.y },
      ];
      const now = routeAt(stops, gone);
      const speed = { x: now.x - last.x, y: now.y - last.y };
      angle = steer(angle, speed, gone);
      last = { x: now.x, y: now.y };
      const scale = now.size / largest;
      const half = (largest * BOX.height) / BOX.width / 2;
      glider.style.transform = `translate(${now.x - largest / 2}px, ${now.y - half}px) rotate(${angle}deg) scale(${scale})`;
      // He jumps aboard while the sheet folds.
      const aboard = smooth(clock.time / (FOLD_SECONDS + 0.12));
      const seat = seatOf(now, angle);
      const jump = Math.sin(Math.PI * aboard) * 90;
      actor.pilot(
        {
          x: mix(boarding.x, seat.x, aboard),
          y: mix(boarding.y, seat.y, aboard) - jump,
        },
        {
          angle: angle * aboard,
          speed: { x: speed.x / seconds, y: speed.y / seconds },
          wide: mix(seated, now.size * SEAT.size, aboard),
        }
      );
      if (clock.time >= FOLD_SECONDS - 0.06 && !hasLeft) {
        hasLeft = true;
        glider.style.opacity = "1";
        sheet.style.opacity = "0";
        for (const animation of sheet.getAnimations()) {
          animation.cancel();
        }
      }
    };

    trip = gsap.to(clock, {
      duration: total,
      ease: "none",
      onComplete: land,
      onUpdate: fly,
      time: total,
    });
  };

  return {
    cancel,
    letGo,
    get isAway() {
      return finish !== undefined;
    },
    send,
  };
};

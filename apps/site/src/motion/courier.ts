import { gsap } from "gsap";
import type { Crew } from "./act.ts";
import type { Point } from "./path.ts";
import { clamp, mix, smooth } from "./path.ts";
import type { Stop } from "./route.ts";
import { routeAt } from "./route.ts";

/**
 * The outline of the plane inside its box, starting at the tail, and the one of
 * a paper. The folded corner of the paper becomes the nose.
 */
const PLANE = "polygon(0% 47.2%, 100% 0%, 100% 0%, 60.3% 100%, 37.5% 66.3%)";
const SHEET =
  "polygon(0% 0%, calc(100% - var(--fold)) 0%, 100% var(--fold), 100% 100%, 0% 100%)";
/** Its box, and where Pingo sits in it, in units of the drawing. */
const BOX = { height: 89, width: 136 };
const SEAT = { size: 74 / 136, x: 55 / 136 - 0.5, y: 39 / 136 - 89 / 136 / 2 };
/** The plane is drawn flying a little upwards. */
const NOSE = -20;
const WING = { room: 84, x: 25, y: 47.5 };
/** A trip to watch, and one for somebody who is already leaving. */
const TRIPS = {
  quick: { flight: 0.46, fold: 0.2, unfold: 0.22 },
  whole: { flight: 2, fold: 0.5, unfold: 0.42 },
};
const FIRST_SECONDS = 2.3;
/** How large the example passes by, next to a plane that somebody sent. */
const EXAMPLE = 0.62;
/** How much smaller it gets for whoever goes on. */
const SMALLER = { asked: 0.3, shown: 0.55 };
/** How far it stays from the text, in pixels. */
const MARGIN = 22;
/** More than this, in screens a second, is a reader who goes on. */
const GOES_ON = 0.12;
const FASTEST = 3.4;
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
interface Turn {
  readonly at: number;
  readonly size: number;
  /** In parts of the screen. */
  readonly x: number;
  readonly y: number;
}

/** No two trips in a row are the same. */
const WAYS: Readonly<Record<"narrow" | "wide", readonly (readonly Turn[])[]>> =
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

/** Measures a line without asking the page, which would lay it out again. */
const makeRuler = () => {
  const context = document.createElement("canvas").getContext("2d");
  let isReady = false;
  return (line: string) => {
    if (!context) {
      return 0;
    }
    if (!isReady) {
      const { fontFamily } = getComputedStyle(document.documentElement);
      context.font = `700 11px ${fontFamily}`;
      isReady = true;
    }
    return context.measureText(line).width;
  };
};

interface Paper {
  /** The element with the text, for the size of its letters. */
  readonly letters: Element;
  readonly paper: HTMLElement;
}

interface Errand {
  /** What an example goes around, because it can be read meanwhile. */
  readonly around: Element;
  readonly from: Paper;
  /** The visitor sent it, instead of only passing by. */
  readonly isAsked: boolean;
  /** The plane is there, and the sheet begins to open. */
  readonly onArrive: () => void;
  /** Whatever happened, the trip is over. */
  readonly onEnd: () => void;
  /** The sheet is a plane now, and it leaves. */
  readonly onFolded: () => void;
  /** The text is on the sheet now, and no longer where it was. */
  readonly onLeave: () => void;
  readonly text: string;
  readonly to: Paper;
}

/** Folds a sheet into a plane, and Pingo flies it to the other device. */
export const makeCourier = ({
  actor,
  face,
  height,
  isWide,
  life,
  page,
  part,
  reader,
  resume,
  scroll,
}: Crew) => {
  const all = part("courier");
  const sheet = part("sheet");
  const glider = part("glider");
  const wing = part("wing");
  const lengthOf = makeRuler();
  let trips = 0;
  let trip: gsap.core.Tween | undefined;
  let errand: Errand | undefined;
  let goal: Box | undefined;

  const middleOf = (element: Element): Box => {
    const box = element.getBoundingClientRect();
    return {
      height: box.height,
      width: box.width,
      x: box.left + box.width / 2,
      y: box.top + box.height / 2 + scroll(),
    };
  };
  /** What a sheet needs to look like a paper of the page. */
  const looksOf = ({ letters, paper }: Paper) => {
    const { fontSize, lineHeight } = getComputedStyle(letters);
    const style = getComputedStyle(paper);
    return {
      box: middleOf(paper),
      color: style.backgroundColor,
      fold: style.getPropertyValue("--fold"),
      fontSize,
      lineHeight,
      padding: style.padding,
      size: { height: paper.offsetHeight, width: paper.offsetWidth },
    };
  };
  type Looks = ReturnType<typeof looksOf>;
  const wear = ({ fold, fontSize, lineHeight, padding, size }: Looks) => {
    sheet.style.setProperty("--fold", fold);
    Object.assign(sheet.style, {
      fontSize,
      height: `${size.height}px`,
      lineHeight,
      padding,
      width: `${size.width}px`,
    });
  };
  const sheetAt = (
    { size }: Looks,
    { x, y }: Point,
    { tall = 1, turn = 0, wide = 1 } = {}
  ) =>
    `translate(${x - size.width / 2}px, ${y - size.height / 2}px) rotate(${turn}deg) scale(${wide}, ${tall})`;

  const clear = () => {
    trip?.kill();
    trip = undefined;
    for (const node of [sheet, glider]) {
      for (const animation of node.getAnimations()) {
        animation.cancel();
      }
    }
    all.hidden = true;
    if (errand) {
      const { onEnd } = errand;
      errand = undefined;
      face.freeze(false);
      onEnd();
    }
  };
  life.onEnd(clear);

  /** Something else matters now. Whoever was on board goes on by himself. */
  const cancel = () => {
    const isAboard = actor.isPiloting;
    clear();
    if (isAboard) {
      resume();
    }
  };

  /** Nobody waits for it anymore, so it is gone before it covers anything. */
  const letGo = () => {
    const { opacity, transform } = glider.style;
    clear();
    if (opacity !== "1") {
      return;
    }
    all.hidden = false;
    const gone = glider.animate(
      [
        { opacity: 1, transform },
        { opacity: 0, transform: `${transform} scale(0.7)` },
      ],
      { duration: 140, easing: "ease-out", fill: "both" }
    );
    gone.onfinish = () => {
      if (!errand) {
        clear();
      }
    };
  };

  /** Writes the first words on the wing, as large as they fit. */
  const letter = (text: string) => {
    const line = shortly(text, (some) => lengthOf(some) < WING.room * 1.35);
    wing.textContent = line;
    const fits = Math.min(1.25, WING.room / Math.max(1, lengthOf(line)));
    wing.setAttribute(
      "transform",
      `translate(${174 + WING.x} ${57 + WING.y}) rotate(-17.2) skewX(-8) scale(${fits})`
    );
  };

  /**
   * The way of an example, around the text between the devices: over it where
   * they are side by side, and else over the empty paper and beside the text.
   */
  const wayAround = (
    start: Point,
    end: Point,
    { largest, text }: { largest: number; text: Box }
  ): Stop[] => {
    const width = page.clientWidth;
    const top = text.y - text.height / 2;
    const whole = largest * EXAMPLE;
    if (isWide()) {
      const room = Math.max(0, top - scroll());
      const size = clamp(room * 1.15, largest * 0.3, whole);
      const y = top - size * 0.36 - MARGIN;
      return [
        { at: 0.24, size: size * 0.55, x: start.x + width * 0.03, y },
        { at: 0.52, size, x: text.x, y: y - MARGIN },
        { at: 0.8, size: size * 0.6, x: end.x + width * 0.04, y },
      ];
    }
    const lane = width - text.x - text.width / 2;
    return [
      { at: 0.34, size: whole, x: width * 0.54, y: start.y - MARGIN },
      {
        at: 0.66,
        size: Math.min(whole, lane - MARGIN),
        x: width - lane / 2,
        y: text.y,
      },
    ];
  };

  const send = (next: Errand) => {
    clear();
    errand = next;
    const { around, from, isAsked, onArrive, onFolded, onLeave, text, to } =
      next;
    const isReading = !isAsked && reader.speed > height() * GOES_ON;
    const { flight, fold, unfold } = isReading ? TRIPS.quick : TRIPS.whole;
    const lasts = isReading || trips > 0 ? flight : FIRST_SECONDS;
    const ways = WAYS[isWide() ? "wide" : "narrow"];
    const way = ways[trips % ways.length] ?? [];
    trips += 1;

    // Everything is read before anything changes.
    const looks = looksOf(from);
    const { box: start } = looks;
    goal = middleOf(to.paper);
    const between = middleOf(around);
    const width = page.clientWidth;
    const largest = isWide()
      ? Math.min(width * 0.54, height() * 0.86)
      : Math.min(width * 1.04, height() * 0.8);
    const small = {
      from: Math.min(start.width * 0.8, largest * 0.55),
      to: Math.min(goal.width * 0.62, largest * 0.5),
    };
    const boarding = actor.point;
    const seated = actor.size;

    all.hidden = false;
    wear(looks);
    sheet.textContent = text;
    letter(text);
    glider.style.width = `${largest}px`;
    glider.style.opacity = "0";
    // He is painted again at every frame, and he passes by fast. A slower phone
    // paints fewer points and shows them larger.
    actor.prepare(
      Math.max(FINE_PIXELS / devicePixelRatio, (largest * SEAT.size) / 1.9)
    );

    // The sheet lifts, and its corners go to the corners of the plane.
    const flat = (wide: number, on: Looks) => ({
      tall: (wide * BOX.height) / BOX.width / on.size.height,
      wide: wide / on.size.width,
    });
    const folded = { x: start.x, y: start.y - 26 };
    sheet.style.opacity = "";
    sheet.animate(
      [
        {
          backgroundColor: looks.color,
          clipPath: SHEET,
          easing: "ease-out",
          transform: sheetAt(looks, start),
        },
        {
          clipPath: SHEET,
          easing: "cubic-bezier(0.6, 0, 0.3, 1)",
          offset: 0.24,
          transform: sheetAt(
            looks,
            { x: start.x, y: start.y - 14 },
            { tall: 1.03, turn: -2.5, wide: 1.03 }
          ),
        },
        {
          backgroundColor: "var(--drop-top)",
          clipPath: PLANE,
          transform: sheetAt(looks, folded, flat(small.from, looks)),
        },
      ],
      { duration: fold * 1000, fill: "both" }
    );
    onLeave();

    let last: Point = folded;
    let angle = 0;
    let hasLeft = false;
    let late = 0;
    const smaller = isAsked ? SMALLER.asked : SMALLER.shown;
    let near = isReading ? smaller : 1;
    const wayAbout = isAsked
      ? undefined
      : wayAround(start, goal, { largest, text: between });
    const clock = { time: 0 };
    const total = fold + lasts;

    const land = () => {
      const there = looksOf(to);
      wear(there);
      sheet.style.opacity = "";
      glider.style.opacity = "0";
      face.freeze(false);
      onArrive();
      const opening = sheet.animate(
        [
          {
            backgroundColor: "var(--drop-top)",
            clipPath: PLANE,
            transform: sheetAt(there, there.box, {
              ...flat(small.to, there),
              turn: angle,
            }),
          },
          {
            clipPath: SHEET,
            offset: 0.72,
            transform: sheetAt(there, there.box, {
              tall: 0.97,
              turn: 1,
              wide: 1.05,
            }),
          },
          {
            backgroundColor: there.color,
            clipPath: SHEET,
            transform: sheetAt(there, there.box),
          },
        ],
        {
          duration: unfold * 1000,
          easing: "cubic-bezier(0.3, 0.7, 0.3, 1)",
          fill: "both",
        }
      );
      // The paper of the page is there in the same frame in which this goes.
      opening.onfinish = clear;
    };

    /** Whoever goes on still sees it land, because it hurries. */
    const hurry = (end: Box, top: number, seconds: number) => {
      const { speed } = reader;
      const isLeaving = speed > height() * GOES_ON;
      const left = (end.y + end.height / 2 - top) / Math.max(1, speed);
      const needs = total - clock.time + unfold;
      const pace = isLeaving
        ? clamp(needs / Math.max(0.1, left * 0.7), 1, FASTEST)
        : 1;
      const now = trip?.timeScale() ?? 1;
      const soon = 1 - Math.exp(-seconds * 9);
      trip?.timeScale(now + (pace - now) * soon);
      const wanted = isLeaving || isReading ? smaller : 1;
      near += (wanted - near) * soon;
    };

    /** The plane and its pilot, at a moment of the trip. */
    const fly = () => {
      const seconds = gsap.ticker.deltaRatio(60) / 60;
      late += seconds > SLOW_SECONDS ? 1 : 0;
      if (late === TOO_LATE) {
        // Counted once more, so that it is only said once.
        late += 1;
        face.freeze(true);
      }
      const gone = clamp((clock.time - fold) / lasts);
      const end = goal ?? start;
      const top = scroll();
      hurry(end, top, seconds);
      const turns =
        wayAbout ??
        way.map(({ at, size, x, y }) => ({
          at,
          size: size * largest,
          x: x * width,
          // What comes after the computer is for reading.
          y: Math.min(top + y * height(), end.y),
        }));
      const now = routeAt(
        [
          {
            at: 0,
            size: small.from,
            x: start.x,
            // Where the page goes along, it comes in from the edge.
            y: Math.max(folded.y, top - small.from * 0.4),
          },
          ...turns.map((turn) => ({
            ...turn,
            size: turn.size * near,
          })),
          { at: 1, size: small.to, x: end.x, y: end.y },
        ],
        gone
      );
      const speed = { x: now.x - last.x, y: now.y - last.y };
      angle = steer(angle, speed, gone);
      last = { x: now.x, y: now.y };
      const scale = now.size / largest;
      const half = (largest * BOX.height) / BOX.width / 2;
      glider.style.transform = `translate(${now.x - largest / 2}px, ${now.y - half}px) rotate(${angle}deg) scale(${scale})`;
      // He jumps aboard while the sheet folds.
      const aboard = smooth(clock.time / (fold + 0.12));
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
      if (clock.time >= fold - 0.06 && !hasLeft) {
        hasLeft = true;
        glider.style.opacity = "1";
        sheet.style.opacity = "0";
        for (const animation of sheet.getAnimations()) {
          animation.cancel();
        }
        onFolded();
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
    /** The trip there is now, if any. */
    get errand() {
      return errand;
    },
    letGo,
    /** The computer may be somewhere else now. */
    measure: () => {
      if (errand) {
        goal = middleOf(errand.to.paper);
      }
    },
    send,
  };
};

import { gsap } from "gsap";
import type { Leg, Point, Spring } from "./path.ts";
import { clamp, mix, momentAt, secondsFor, settle, smooth } from "./path.ts";
import type { Pass } from "./route.ts";
import { routeAt } from "./route.ts";

/** Where Pingo can be, measured in pixels of the page. */
export interface Place {
  /** His feet. It is asked again at every frame, so it may move. */
  readonly at: () => Point;
  /** How wide his light is. */
  readonly glow: number;
  /** Whether it moves with the scroll, and he has to go along. */
  readonly moves: boolean;
  /** How wide he is. */
  readonly size: number;
  /** The part of the page where this place stays still on the screen. */
  readonly stays: { readonly from: number; readonly length: number } | null;
}

export interface Trip {
  readonly loops?: number;
  readonly rise?: number;
  readonly seconds?: number;
  readonly tour?: readonly Pass[];
}

type Doing =
  "crouches" | "flies" | "held" | "pilots" | "rides" | "sits" | "thrown";

const CROUCH_SECONDS = 0.13;
/** How far off the screen he may wait before he flies in, in screens. */
const NEARBY = 0.1;
const BODY = { damping: 15, stiffness: 300 };
const LEAN = { damping: 17, stiffness: 170 };
const LIGHT = { damping: 15, stiffness: 90 };
const GRAVITY = 2600;
/** His feet and his middle, in the 100 units of the drawing. */
const FEET = 0.92;
const MIDDLE = 0.52;

const { abs, exp, hypot, max, min, tanh } = Math;

/**
 * The one Pingo of the page. He is told where he belongs, and gets there from
 * wherever he is: a jump, a change of mind and a new layout are all the same.
 * Nothing runs while he sits, because the browser scrolls him with the page.
 */
export const makeActor = (
  stage: HTMLElement,
  {
    onFly,
    onLand,
    onMove,
    screen,
  }: {
    readonly onFly: (from: Point) => void;
    readonly onLand: () => void;
    /** Once a frame, only while he is in the air. */
    readonly onMove: (point: Point, size: number) => void;
    /** What part of the page is on the screen. */
    readonly screen: () => {
      readonly bottom: number;
      readonly height: number;
      readonly left: number;
      readonly right: number;
      readonly top: number;
    };
  }
) => {
  const find = (name: string) => {
    const part = stage.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (!part) {
      throw new Error(`The stage has no ${name}`);
    }
    return part;
  };
  const self = find("actor");
  const body = find("body");
  const light = find("light");
  const carriers = [find("front"), find("back")];

  let doing: Doing = "sits";
  let place: Place | undefined;
  let leg: Leg | undefined;
  let along = 0;
  let crouched = 0;
  let trip: Trip = {};
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let size = 0;
  let drawnSize = 0;
  let fromSize = 0;
  let turn = 0;
  let origin = 0;
  let running = false;
  const tall: Spring = { speed: 0, value: 1 };
  const lean: Spring = { speed: 0, value: 0 };
  /** What is left of a loop he did not finish. */
  const spun: Spring = { speed: 0, value: 0 };
  const glow: Spring = { speed: 0, value: 0 };

  /** How far down a part that stays still already is from where it began. */
  const slid = (stays: Place["stays"]) => {
    const { height, top } = screen();
    return stays ? clamp(top - stays.from, 0, stays.length - height) : 0;
  };

  /** Makes the page hold him where the place stays still, or lets him go. */
  let carried: Place["stays"] = null;
  const carry = (stays: Place["stays"]) => {
    carried = stays;
    origin = stays?.from ?? 0;
    for (const carrier of carriers) {
      carrier.style.top = `${origin}px`;
      carrier.style.height = stays ? `${stays.length}px` : "";
      carrier.toggleAttribute("data-stays", stays !== null);
    }
  };

  /** From here on he moves on his own, from where he is on the screen. */
  const letGo = () => {
    y += slid(carried);
    carry(null);
  };

  /** He is drawn at one size, and scaled only while he changes. */
  const redraw = (width: number) => {
    if (abs(width - drawnSize) > 0.5) {
      drawnSize = width;
      self.style.width = `${width}px`;
    }
  };

  const draw = () => {
    const scale = drawnSize > 0 ? size / drawnSize : 1;
    const top = y - origin;
    self.style.transform = `translate3d(${x - drawnSize / 2}px, ${top - drawnSize * FEET}px, 0) scale(${scale})`;
    const wide = 1 / Math.sqrt(max(0.3, tall.value));
    const angle = lean.value + spun.value + turn;
    body.style.transform = `rotate(${angle}deg) scale(${wide}, ${tall.value})`;
    light.style.transform = `translate3d(${x}px, ${top - size * (FEET - MIDDLE)}px, 0) scale(${max(0.01, glow.value) / 1000})`;
  };

  const isCalm = () =>
    abs(tall.value - 1) < 0.002 &&
    abs(tall.speed) < 0.02 &&
    abs(lean.value) < 0.05 &&
    abs(lean.speed) < 0.5 &&
    abs(spun.value) < 0.05 &&
    (!place || abs(glow.value - place.glow) < 0.5);

  /** Rising he leads with the tip, and falling he trails it, as a drop. */
  const airborne = () => ({
    lean: 30 * tanh(vx / 620) * -tanh(vy / 420) + 7 * tanh(vx / 900),
    tall: 1 + 0.2 * tanh(abs(vy) / 1100) - 0.05 * tanh(abs(vx) / 1400),
  });
  /** How his body wants to be, for what he is doing. */
  const postures: Record<Doing, () => { lean: number; tall: number }> = {
    crouches: () => ({ lean: 0, tall: 0.76 }),
    flies: airborne,
    held: () => ({ lean: 16 * tanh(vx / 900), tall: 1.07 }),
    pilots: () => ({ lean: 0, tall: 1 }),
    rides: () => ({ lean: 13 * tanh(vx / 700), tall: 1 }),
    sits: () => ({ lean: 0, tall: 1 }),
    thrown: airborne,
  };

  /** The screen moves on while he shows off in it. */
  const placeOnTour = ({ from, tour = [] }: Leg, to: Point) => {
    const { height, right, top } = screen();
    return routeAt(
      [
        { at: 0, size, x: from.x, y: max(from.y, top - size * 0.3) },
        ...tour.map((pass) => ({
          at: pass.at,
          size,
          x: pass.x * right,
          y: top + pass.y * height,
        })),
        { at: 1, size, ...to },
      ],
      along
    );
  };

  const move = (seconds: number) => {
    const before = { x, y };
    if (doing === "crouches") {
      crouched += seconds;
      if (crouched >= CROUCH_SECONDS) {
        takeOff();
      }
    } else if (doing === "flies" && leg && place) {
      along = min(1, along + seconds / leg.seconds);
      hurry();
      const to = place.at();
      if (leg.tour) {
        ({ x, y } = placeOnTour(leg, to));
        vx = (x - before.x) / seconds;
        vy = (y - before.y) / seconds;
      } else {
        ({ turn, vx, vy, x, y } = momentAt(leg, to, along));
      }
      size = mix(fromSize, place.size, smooth(along));
      onMove({ x, y: y - size * (FEET - MIDDLE) }, size);
      if (along >= 1) {
        land();
      }
    } else if (doing === "rides" && place) {
      const to = place.at();
      const pull = 1 - exp(-seconds * 13);
      x += (to.x - x) * pull;
      y += (to.y - y) * pull;
      vx = (x - before.x) / seconds;
      vy = (y - before.y) / seconds;
    } else if (doing === "thrown") {
      fall(seconds);
    } else if (doing === "held") {
      const fade = exp(-seconds * 12);
      vx *= fade;
      vy *= fade;
    }
  };

  const tick = (_time: number, delta: number) => {
    // A slow frame makes him late, and never makes him jump.
    const seconds = min(delta / 1000, 0.05);
    move(seconds);
    const isInAir = doing === "flies" || doing === "thrown";
    const posture = postures[doing]();
    settle(lean, posture.lean, seconds, LEAN);
    settle(spun, 0, seconds, LEAN);
    settle(tall, posture.tall, seconds, BODY);
    tall.value = clamp(tall.value, 0.55, 1.5);
    if (place) {
      const dim = isInAir ? 0.62 : 1;
      settle(glow, place.glow * dim, seconds, LIGHT);
    }
    draw();

    const isResting =
      doing === "sits" ||
      ((doing === "rides" || doing === "held") && hypot(vx, vy) < 3);
    if (isResting && isCalm()) {
      sleep();
    }
  };

  const wake = () => {
    if (!running) {
      running = true;
      gsap.ticker.add(tick);
    }
  };
  const sleep = () => {
    running = false;
    gsap.ticker.remove(tick);
  };

  /** Waits just outside of the screen, on the side he comes from. */
  const comeCloser = () => {
    const { bottom, height, left, right, top } = screen();
    const margin = height * NEARBY + size;
    y = clamp(y, top - margin, bottom + margin);
    x = clamp(x, left - size, right + size);
  };

  /** Whoever scrolls faster than he flies finds him at the edge, coming. */
  const hurry = () => {
    if (!leg || leg.tour) {
      return;
    }
    const { bottom, height, top } = screen();
    const margin = height * NEARBY + size;
    const isBehind = y < top - margin && vy > 0;
    const isAhead = y > bottom + margin && vy < 0;
    if (isBehind || isAhead) {
      const seconds = max(0.42, leg.seconds * (1 - along));
      y = isBehind ? top - margin * 0.6 : bottom + margin * 0.6;
      leg = {
        from: { x, y },
        loops: along < 0.3 ? leg.loops : 0,
        rise: leg.rise,
        seconds,
        velocity: { x: vx, y: isBehind ? 900 : -900 },
      };
      along = 0;
      fromSize = size;
      onFly({ x, y });
    }
  };

  const takeOff = () => {
    if (!place) {
      return;
    }
    letGo();
    comeCloser();
    fromSize = size;
    redraw(max(size, place.size));
    const to = place.at();
    leg = {
      from: { x, y },
      loops: trip.loops ?? 0,
      rise: trip.rise ?? 1,
      seconds: trip.seconds ?? secondsFor({ x, y }, to),
      tour: trip.tour,
      velocity: { x: vx, y: vy },
    };
    // An unfinished loop unwinds, the short way around.
    const left = (((spun.value + turn) % 360) + 540) % 360;
    spun.value = left - 180;
    turn = 0;
    along = 0;
    doing = "flies";
    onFly({ x, y });
  };

  const land = () => {
    if (!place) {
      return;
    }
    const to = place.at();
    ({ x, y } = to);
    ({ size } = place);
    redraw(size);
    turn = 0;
    leg = undefined;
    // All of the fall goes into the squash.
    tall.speed = -7.5;
    vx = 0;
    vy = 0;
    carry(place.stays);
    ({ y } = sitting(place));
    doing = place.moves ? "rides" : "sits";
    onLand();
  };

  /** Where he sits in a part that stays still, as if it had not begun to. */
  const sitting = (where: Place): Point => {
    const at = where.at();
    return { x: at.x, y: at.y - slid(where.stays) };
  };

  /** Falls, and bounces on the edges of the screen, until he has had enough. */
  let fallen = 0;
  const fall = (seconds: number) => {
    const { bottom, left, right, top } = screen();
    fallen += seconds;
    vy += GRAVITY * seconds;
    x += vx * seconds;
    y += vy * seconds;
    const half = size * 0.4;
    if ((x < left + half && vx < 0) || (x > right - half && vx > 0)) {
      vx *= -0.68;
      x = clamp(x, left + half, right - half);
      tall.speed += 3;
    }
    if (y - size * 0.8 < top && vy < 0) {
      vy *= -0.6;
      y = top + size * 0.8;
      tall.speed -= 4;
    }
    if (y > bottom && vy > 0) {
      vy *= -0.62;
      vx *= 0.8;
      y = bottom;
      tall.speed -= min(9, abs(vy) / 130);
    }
    onMove({ x, y: y - size * (FEET - MIDDLE) }, size);
    if (fallen > 1.15) {
      takeOff();
    }
  };

  return {
    /** The element that people see and touch. */
    element: self,
    get isInAir() {
      return doing !== "sits" && doing !== "rides" && doing !== "held";
    },
    get isHeld() {
      return doing === "held";
    },
    get size() {
      return size;
    },
    get point(): Point {
      return { x, y: y + slid(carried) };
    },
    /** Puts him somewhere without a trip, such as where he already is. */
    appear: (where: Place) => {
      place = where;
      ({ size } = where);
      redraw(size);
      carry(where.stays);
      ({ x, y } = sitting(where));
      glow.value = where.glow;
      doing = where.moves ? "rides" : "sits";
      draw();
    },
    /** He comes from outside of the screen to where he belongs. */
    enter: (where: Place) => {
      const { right, top } = screen();
      ({ size } = where);
      x = right + size;
      y = top + size;
      glow.value = 0;
      place = where;
      trip = {};
      takeOff();
      wake();
    },
    /** Takes him somewhere else, whatever he is doing. */
    go: (where: Place, how: Trip = {}) => {
      place = where;
      trip = how;
      if (doing === "held") {
        return;
      }
      if (doing === "sits" || doing === "rides") {
        // He gathers himself first, and by then he looks where he is going.
        if (doing === "sits") {
          vx = 0;
          vy = 0;
        }
        const at = screen();
        const feet = y + slid(carried);
        const isSeen = feet > at.top && feet - size < at.bottom;
        // A short hop needs less of it.
        const isQuick = (how.seconds ?? 1) < 0.5;
        crouched = isSeen && !isQuick ? 0 : CROUCH_SECONDS * 0.7;
        doing = "crouches";
      } else if (doing === "flies" || doing === "pilots") {
        takeOff();
      }
      wake();
    },
    /** In the hand of the person, exactly under the finger. */
    hold: (at: Point, speed: Point) => {
      if (doing !== "held") {
        letGo();
        spun.value += turn;
        turn = 0;
      }
      doing = "held";
      ({ x, y } = at);
      vx = speed.x;
      vy = speed.y;
      draw();
      wake();
    },
    /** Takes a seat in something that flies, which says where he is. */
    pilot: (
      at: Point,
      { angle, speed, wide }: { angle: number; speed: Point; wide: number }
    ) => {
      if (doing !== "pilots") {
        letGo();
        spun.value += turn;
        doing = "pilots";
      }
      ({ x, y } = at);
      vx = speed.x;
      vy = speed.y;
      turn = angle;
      size = wide;
      onMove({ x, y: y - size * (FEET - MIDDLE) }, size);
      wake();
    },
    /** Draws him sharp for the largest he will be. */
    prepare: (wide: number) => {
      redraw(max(wide, drawnSize));
      draw();
    },
    /** Jumps where he is, as when somebody pokes him. */
    hop: (strength = 1) => {
      if (doing === "sits" || doing === "rides") {
        tall.speed -= 8 * strength;
        wake();
      }
    },
    /** The page changed under him. */
    settleAgain: (where: Place) => {
      place = where;
      if (doing === "sits" || doing === "rides") {
        ({ size } = where);
        redraw(size);
        carry(where.stays);
        ({ x, y } = sitting(where));
        doing = where.moves ? "rides" : "sits";
        draw();
        wake();
      }
    },
    /** The place moves with the scroll, and he has to follow it. */
    follow: () => {
      if (doing === "rides") {
        wake();
      }
    },
    stop: () => {
      sleep();
      carry(null);
      for (const part of [self, body, light]) {
        part.removeAttribute("style");
      }
    },
    /** Let go in the air. He keeps the speed of the hand. */
    throwAway: (speed: Point) => {
      vx = clamp(speed.x, -2600, 2600);
      vy = clamp(speed.y, -2600, 2600);
      fallen = hypot(vx, vy) < 260 ? 9 : 0;
      doing = "thrown";
      wake();
    },
  };
};

export type Actor = ReturnType<typeof makeActor>;

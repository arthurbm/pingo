import { gsap } from "gsap";
import type { Leg, Point, Spring } from "./path.ts";
import {
  clamp,
  clearLane,
  mix,
  momentAt,
  secondsFor,
  settle,
  smooth,
} from "./path.ts";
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
  /** He stays lower than this in the page while he shows off. */
  readonly below?: number | undefined;
  readonly loops?: number;
  readonly rise?: number;
  readonly seconds?: number;
  readonly tour?: readonly Pass[];
}

type Doing =
  "crouches" | "flies" | "held" | "pilots" | "rides" | "sits" | "thrown";

const CROUCH_SECONDS = 0.11;
/** Over text he goes far from the page: this wide, and as fast as ever. */
const FAR = 34;
/** From here on he comes down, as large as he will be. */
const COMES_DOWN = 0.7;
/** How long before he gets somewhere he knows what is there. */
const FORESEES_SECONDS = 0.1;
/** How near he comes to a button while he shows off, in pixels. */
const ROOM = 12;
const BODY = { damping: 15, stiffness: 300 };
const LEAN = { damping: 17, stiffness: 170 };
const GLOW = { damping: 15, stiffness: 90 };
/** How wide his light is drawn, as in `stage.css`. It is soft, so it can grow. */
const LIGHT = 384;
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
export const makeActor = ({
  onFly,
  onLand,
  onMove,
  part: find,
  screen,
  under,
}: {
  readonly onFly: (from: Point) => void;
  readonly onLand: () => void;
  /** Once a frame, only while he is in the air. */
  readonly onMove: (point: Point, size: number) => void;
  /** Finds a part of the stage by its name. */
  readonly part: (name: string) => HTMLElement;
  /** What part of the page is on the screen. */
  readonly screen: () => {
    readonly bottom: number;
    readonly height: number;
    readonly left: number;
    readonly right: number;
    /** How fast it goes down the page, in pixels a second. */
    readonly speed: number;
    readonly top: number;
  };
  /** How much of a circle is over text, in pixels. */
  readonly under: (x: number, y: number, radius: number) => number;
}) => {
  const self = find("actor");
  const body = find("body");
  const light = find("light");
  const carriers = [find("front"), find("back")];

  let doing: Doing = "sits";
  let place: Place | undefined;
  let leg: Leg | undefined;
  /** Where the screen was when he left. He starts from the screen, and not
   * from the page, so that nobody scrolls away from him. */
  let leftAt = { isMoving: false, top: 0 };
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
  /** How large he is for how near he is to the page. */
  let nearness = 1;
  /** How large he would be next to it. */
  let whole = 0;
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
    light.style.transform = `translate3d(${x}px, ${top - size * (FEET - MIDDLE)}px, 0) scale(${max(1, glow.value) / LIGHT})`;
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

  /** The way as it is now that the screen is somewhere else. */
  const legNow = (now: Leg): Leg => {
    const begins = leftAt.isMoving ? 1 : smooth(along / 0.16);
    const { x: fromX, y: fromY } = now.from;
    const moved = (screen().top - leftAt.top) * begins;
    return { ...now, from: { x: fromX, y: fromY + moved } };
  };

  /** Never over the edge of the screen, if both of its ends are in it. */
  const underTheEdge = (wanted: number, from: number, to: number) => {
    const ceiling = min(screen().top + size * 1.04, mix(from, to, along));
    return wanted < ceiling ? ceiling - (ceiling - wanted) * 0.12 : wanted;
  };

  /** Small over text, and himself everywhere else. */
  const grow = (seconds: number, to: Point, now?: Leg) => {
    whole = mix(fromSize, place?.size ?? size, smooth(along));
    const next = now
      ? momentAt(now, to, min(1, along + FORESEES_SECONDS / now.seconds))
      : { x: x + vx * FORESEES_SECONDS, y: y + vy * FORESEES_SECONDS };
    const isOver = [{ x, y }, next].some(
      (point) => under(point.x, point.y - whole * 0.4, whole * 0.42) > 0
    );
    const wanted = isOver ? min(1, FAR / whole) : 1;
    nearness += (wanted - nearness) * (1 - exp(-seconds * 17));
    const lands = smooth((along - COMES_DOWN) / (1 - COMES_DOWN));
    size = whole * mix(nearness, 1, lands);
  };

  /** The screen moves on while he shows off in it. */
  const placeOnTour = (
    { from, seconds, tour = [], velocity }: Leg,
    to: Point
  ) => {
    const { height, right, top } = screen();
    // He turns into it with the speed he had.
    const passed = along * seconds;
    const fades = max(0, 1 - passed / 0.3) ** 2 * passed;
    const on = routeAt(
      [
        { at: 0, size, x: from.x, y: max(from.y, top - size * 0.3) },
        ...tour.map((pass) => ({
          at: pass.at,
          size,
          x: pass.x * right,
          // Never over the one thing to press here.
          y: min(
            to.y - size * 0.2,
            max(
              top + pass.y * height,
              (trip.below ?? 0) + (place?.size ?? size) + ROOM
            )
          ),
        })),
        { at: 1, size, ...to },
      ],
      along
    );
    return { x: on.x + velocity.x * fades, y: on.y + velocity.y * fades };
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
      const to = place.at();
      if (leg.tour) {
        ({ x, y } = placeOnTour(leg, to));
        vx = (x - before.x) / seconds;
        vy = (y - before.y) / seconds;
        grow(seconds, to);
      } else {
        const now = legNow(leg);
        ({ turn, vx, vy, x, y } = momentAt(now, to, along));
        y = underTheEdge(y, now.from.y, to.y);
        grow(seconds, to, now);
      }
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
      settle(glow, place.glow * dim, seconds, GLOW);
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

  /** Whoever cannot be seen comes in from the nearest edge. */
  const comeCloser = () => {
    const { bottom, left, right, top } = screen();
    y = clamp(y, top - size * 0.1, bottom + size);
    x = clamp(x, left - size * 0.4, right + size * 0.4);
  };

  const takeOff = () => {
    if (!place) {
      return;
    }
    letGo();
    comeCloser();
    fromSize = doing === "flies" ? whole : size;
    redraw(max(size, place.size));
    const to = place.at();
    const { right, speed, top } = screen();
    leftAt = { isMoving: doing === "flies", top };
    leg = {
      from: { x, y },
      lane: 0,
      loops: trip.loops ?? 0,
      rise: trip.rise ?? 1,
      seconds: trip.seconds ?? secondsFor({ x, y }, to),
      tour: trip.tour,
      velocity: { x: vx, y: vy },
    };
    if (!(leg.tour || leg.loops > 0)) {
      const lane = clearLane(leg, to, {
        right,
        room: FAR * 0.7,
        speed,
        under: (point) =>
          min(1, under(point.x, point.y - FAR * 0.4, FAR * 0.45) / FAR),
      });
      leg = { ...leg, lane };
    }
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
    nearness = 1;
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
    /** Seconds until he is where he goes, if he flies there by himself. */
    get arrives() {
      if (doing === "crouches") {
        return CROUCH_SECONDS + (trip.seconds ?? 0.6);
      }
      return leg ? leg.seconds * (1 - along) : 0.6;
    },
    /** The element that people see and touch. */
    element: self,
    get isHeld() {
      return doing === "held";
    },
    /** Whether something else carries him, and has to let him go. */
    get isPiloting() {
      return doing === "pilots";
    },
    get isInAir() {
      return doing !== "sits" && doing !== "rides" && doing !== "held";
    },
    get size() {
      return size;
    },
    get point(): Point {
      return { x, y: y + slid(carried) };
    },
    /**
     * Puts him somewhere without a trip, whatever he was doing. It is where he
     * already is, or the page is another one now. Only a hand keeps him.
     */
    appear: (where: Place) => {
      place = where;
      if (doing === "held") {
        return false;
      }
      leg = undefined;
      turn = 0;
      nearness = 1;
      vx = 0;
      vy = 0;
      spun.value = 0;
      ({ size } = where);
      redraw(size);
      carry(where.stays);
      ({ x, y } = sitting(where));
      glow.value = where.glow;
      doing = where.moves ? "rides" : "sits";
      draw();
      wake();
      return true;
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

import type { Crew } from "./act.ts";
import { all } from "./act.ts";
import { makePaint } from "./colors.ts";
import { makeHands } from "./hands.ts";
import { makeSoft } from "./letters.ts";
import type { Point } from "./path.ts";
import { LAST_FLIGHT, roles } from "./places.ts";

/** Nobody did anything for this long, so he finds something to do. */
const BORED_MILLIS = 7000;
/** This many pokes, one right after the other, and he goes for a spin. */
const TOO_MANY = 5;
const TOO_SOON_MILLIS = 900;
const LIT_MILLIS = 2600;

/** What answers to a visitor who plays, and what nobody has to discover. */
export const makePlay = (
  crew: Crew,
  { onTaken, ping }: { onTaken: () => void; ping: () => void }
) => {
  const { actor, face, here, height, isWide, on, page, part, scroll } = crew;
  const paint = makePaint(document.documentElement);
  const soft = makeSoft(page);
  const timers = new Set<number>();
  const later = (millis: number, what: () => void) => {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      what();
    }, millis);
    timers.add(timer);
  };
  const roleNow = () => roles[here()?.spot.name ?? ""] ?? {};

  /** Goes back to what he does in this place, if he is still there. */
  const settle = (name: string | undefined) => {
    const now = here();
    if (now?.landed && now.spot.name === name) {
      face.hold(roleNow().holds ?? null);
    }
  };

  const flip = () => {
    part("bob").animate(
      [
        { easing: "cubic-bezier(0.2, 0.7, 0.4, 1)", transform: "none" },
        {
          easing: "cubic-bezier(0.6, 0, 0.8, 0.3)",
          offset: 0.5,
          transform: "translateY(-62%) rotate(180deg)",
        },
        { transform: "translateY(0) rotate(360deg)" },
      ],
      { duration: 620 }
    ).onfinish = () => actor.hop(0.9);
  };

  let pokes = 0;
  let pokedAt = Number.NEGATIVE_INFINITY;
  const poke = () => {
    const now = performance.now();
    pokes = now - pokedAt < TOO_SOON_MILLIS ? pokes + 1 : 1;
    pokedAt = now;
    paint.next();
    ping();
    const place = here();
    if (!place?.landed) {
      return;
    }
    if (pokes >= TOO_MANY) {
      pokes = 0;
      const tour = LAST_FLIGHT[isWide() ? "wide" : "narrow"];
      onTaken();
      actor.go(place.spot, { seconds: 2.4, tour });
      return;
    }
    actor.hop(1);
    if (roleNow().holds) {
      // Whoever sleeps or thinks wakes up, and then goes back to it.
      face.hold(null);
      later(2100, () => settle(place.spot.name));
    }
    face.play(roleNow().holds === "nap" ? "blocked" : "done");
    for (const word of all(place.spot.scene, ".off-word")) {
      word.dataset.lit = "";
      later(LIT_MILLIS, () => word.removeAttribute("data-lit"));
    }
  };

  let grip: Point = { x: 0, y: 0 };
  const endHands = makeHands(actor.element, {
    onCarry: (at, speed) => {
      actor.hold(
        { x: at.x - grip.x, y: at.y - grip.y + scroll() },
        { x: speed.x, y: speed.y }
      );
      soft.brush(at, speed);
    },
    onPick: (at) => {
      if (actor.isInAir) {
        return false;
      }
      const { x, y } = actor.point;
      grip = { x: at.x - x, y: at.y + scroll() - y };
      onTaken();
      face.hold("look");
      actor.hold({ x, y }, { x: 0, y: 0 });
      return true;
    },
    onPoke: poke,
    onThrow: (speed) => {
      face.hold(null);
      actor.element.dataset.flying = "";
      actor.throwAway(speed);
    },
  });

  /** Looks at something for a moment, and back at what he was looking at. */
  const glance = (what: () => DOMRect | undefined) => face.glance(what, 1600);
  on(page, "focusin", (event) => {
    const { target } = event;
    if (
      target instanceof HTMLElement &&
      target !== actor.element &&
      target.matches(":focus-visible")
    ) {
      glance(() => target.getBoundingClientRect());
    }
  });
  on(page, "pointerdown", ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse") {
      glance(() => new DOMRect(clientX, clientY, 1, 1));
    }
  });
  for (const button of all(page, "[data-main-button]")) {
    for (const kind of ["pointerenter", "focus"] as const) {
      on(button, kind, () => {
        if (here()?.landed && here()?.spot.name === "go") {
          face.play("done");
          actor.hop(0.8);
        }
      });
    }
  }

  // ---- Alone, he does not stand there like a picture.
  let bored: number | undefined;
  let turn = 0;
  const isSeen = () => {
    const feet = actor.point.y - scroll();
    return feet > 0 && feet - actor.size < height();
  };
  const antics = [
    () => face.play("look"),
    flip,
    () => {
      actor.hop(0.8);
      later(260, () => actor.hop(0.8));
      later(520, () => actor.hop(1.1));
    },
    () => face.play("done"),
  ];
  const amuse = () => {
    clearTimeout(bored);
    bored = window.setTimeout(() => {
      if (here()?.landed && !roleNow().holds && isSeen() && !document.hidden) {
        antics[turn % antics.length]?.();
        turn += 1;
      }
      amuse();
    }, BORED_MILLIS);
  };
  for (const kind of ["pointermove", "pointerdown", "keydown"] as const) {
    on(page, kind, (event) => {
      if (event.isTrusted) {
        amuse();
      }
    });
  }
  amuse();

  return {
    /** Somebody is there, because the page scrolls. */
    onScroll: amuse,
    stop: () => {
      clearTimeout(bored);
      for (const timer of timers) {
        clearTimeout(timer);
      }
      endHands();
      soft.stop();
      paint.clear();
      for (const word of all(page, "[data-lit]")) {
        word.removeAttribute("data-lit");
      }
    },
  };
};

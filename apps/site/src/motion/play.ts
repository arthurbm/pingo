import type { Crew } from "./act.ts";
import { all } from "./act.ts";
import { makePaint } from "./colors.ts";
import { makeHands } from "./hands.ts";
import { makeSoft } from "./letters.ts";
import type { Point } from "./path.ts";
import { LAST_FLIGHT, roleOf } from "./places.ts";

/** Nobody did anything for this long, so he does one thing by himself. */
const BORED_MILLIS = 7000;
/** And then, with nobody there, he falls asleep. */
const SLEEPY_MILLIS = 16_000;
/** This many pokes, one right after the other, and he goes for a spin. */
const TOO_MANY = 5;
const TOO_SOON_MILLIS = 900;
const LIT_MILLIS = 2600;

/** What answers to a visitor who plays, and what nobody has to discover. */
export const makePlay = (
  crew: Crew,
  { onTaken, ping }: { onTaken: () => void; ping: () => void }
) => {
  const { actor, face, here, height, isWide, life, page, part, scroll } = crew;
  const paint = makePaint(document.documentElement);
  const soft = makeSoft(life, page);
  const roleNow = () => roleOf(here()?.spot.name);

  /** Goes back to what he does in this place, if he is still there. */
  const settle = (name: string | undefined) => {
    const now = here();
    if (now?.landed && now.spot.name === name) {
      face.hold(roleNow().holds ?? null);
    }
  };

  const flip = () => {
    const turn = part("bob").animate(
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
    );
    life.runs(turn).onfinish = () => actor.hop(0.9);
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
      life.later(2100, () => settle(place.spot.name));
    }
    face.play(roleNow().holds === "nap" ? "blocked" : "done");
    for (const word of all(place.spot.scene, ".off-word")) {
      word.dataset.lit = "";
      life.later(LIT_MILLIS, () => word.removeAttribute("data-lit"));
    }
  };

  let grip: Point = { x: 0, y: 0 };
  makeHands(life, actor.element, {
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
  life.on(page, "focusin", (event) => {
    const { target } = event;
    if (
      target instanceof HTMLElement &&
      target !== actor.element &&
      target.matches(":focus-visible")
    ) {
      glance(() => target.getBoundingClientRect());
    }
  });
  life.on(page, "pointerdown", ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse") {
      glance(() => new DOMRect(clientX, clientY, 1, 1));
    }
  });
  // The same as a poke, for whoever cannot catch him.
  for (const button of all(document.body, "[data-recolor]")) {
    life.on(button, "click", poke);
  }
  for (const button of all(page, "[data-main-button]")) {
    for (const kind of ["pointerenter", "focus"] as const) {
      life.on(button, kind, () => {
        if (here()?.landed && here()?.spot.name === "go") {
          face.play("done");
          actor.hop(0.8);
        }
      });
    }
  }

  // ---- Alone, he does not stand there like a picture, and never nags.
  let endBored: (() => void) | undefined;
  let turn = 0;
  let isAsleep = false;
  const isAlone = () => {
    const feet = actor.point.y - scroll();
    const isSeen = feet > 0 && feet - actor.size < height();
    return here()?.landed && !roleNow().holds && isSeen && !document.hidden;
  };
  const antics = [
    () => face.play("look"),
    flip,
    () => {
      actor.hop(0.8);
      life.later(260, () => actor.hop(0.8));
      life.later(520, () => actor.hop(1.1));
    },
    () => face.play("done"),
  ];
  /** Somebody is there. */
  const amuse = () => {
    endBored?.();
    if (isAsleep) {
      isAsleep = false;
      settle(here()?.spot.name);
    }
    endBored = life.later(BORED_MILLIS, () => {
      if (isAlone()) {
        antics[turn % antics.length]?.();
        turn += 1;
      }
      endBored = life.later(SLEEPY_MILLIS, () => {
        if (isAlone()) {
          isAsleep = true;
          face.hold("nap");
        }
      });
    });
  };
  for (const kind of ["pointermove", "pointerdown", "keydown"] as const) {
    life.on(page, kind, (event) => {
      if (event.isTrusted) {
        amuse();
      }
    });
  }
  amuse();
  life.onEnd(() => {
    paint.clear();
    for (const word of all(page, "[data-lit]")) {
      word.removeAttribute("data-lit");
    }
  });

  return {
    /** Somebody is there, because the page scrolls. */
    onScroll: amuse,
  };
};

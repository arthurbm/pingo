import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { makeActor } from "./actor.ts";
import { makeFace } from "./face.ts";
import { clamp } from "./path.ts";
import type { Spot } from "./places.ts";
import { readSpots, roles, spotAt } from "./places.ts";
import { makeTrail } from "./trail.ts";

gsap.registerPlugin(ScrollTrigger);

/** The same query as the wide layout in the styles. */
const WIDE = "(min-width: 48em) and (min-aspect-ratio: 1 / 1)";
const AWAKE_EVERY_MILLIS = 4000;
const LOOP_FROM = 380;
/** How long a flight takes, more or less: he leaves that much ahead. */
const LEAD_SECONDS = 0.55;
/** The scroll has stopped when nothing came for this long. */
const STILL_MILLIS = 140;

/**
 * Brings the page to life. Everything it does can be undone by calling what it
 * returns, and then the page is the still one again.
 */
export const play = (stage: HTMLElement) => {
  const root = document.documentElement;
  const page = stage.parentElement ?? document.body;
  const part = (name: string) => {
    const found = stage.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (!found) {
      throw new Error(`The stage has no ${name}`);
    }
    return found;
  };
  const undo: (() => void)[] = [];
  const on = <Kind extends keyof WindowEventMap>(
    kind: Kind,
    listen: (event: WindowEventMap[Kind]) => void
  ) => {
    addEventListener(kind, listen, { passive: true });
    undo.push(() => removeEventListener(kind, listen));
  };

  stage.hidden = false;
  let height = 0;
  let pageTop = 0;
  const scroll = () => scrollY - pageTop;
  const screen = () => ({
    bottom: scroll() + height,
    height,
    left: 0,
    right: page.clientWidth,
    top: scroll(),
  });

  let spots: readonly Spot[] = [];
  let here: Spot | undefined;
  let hasLanded = false;
  let awakeAt = 0;
  let lead = 0;

  const face = makeFace(part("face"), part("secret"));
  const trail = makeTrail(part("dots"));
  let flown = 0;
  const actor = makeActor(stage, {
    onFly: (from) => {
      trail.begin(from);
      flown = 0;
    },
    onLand: () => land(),
    onMove: (point, size) => {
      trail.follow(point, size);
      flown += 1;
      if (flown % 5 === 0) {
        face.look();
      }
    },
    screen,
  });

  /** What there is to look at from a place. */
  const subjectOf = (spot: Spot) => {
    const { looks } = roles[spot.name] ?? {};
    if (!looks) {
      return;
    }
    const seen = () =>
      [...spot.scene.querySelectorAll(looks)].find(
        (node) => node.getClientRects().length > 0
      );
    return () => seen()?.getBoundingClientRect();
  };

  const leave = (spot: Spot) => {
    for (const node of page.querySelectorAll("[data-here]")) {
      node.removeAttribute("data-here");
    }
    face.keepSecret(false);
    face.hold(null);
    // Before he goes, he looks where he is going.
    face.lookAt(() => {
      const { x, y } = spot.at();
      return new DOMRect(x, y - scroll(), 1, 1);
    });
    hasLanded = false;
  };

  const land = () => {
    if (!here) {
      return;
    }
    const role = roles[here.name] ?? {};
    hasLanded = true;
    here.element.dataset.here = "";
    actor.element.removeAttribute("data-flying");
    face.lookAt(subjectOf(here));
    face.keepSecret(role.secret === true);
    if (role.holds) {
      face.hold(role.holds);
    } else if (role.plays) {
      face.play(role.plays);
    }
    ping(here);
  };

  /** A landing sends out a wave, and the letter gives way a little. */
  const ping = (spot: Spot) => {
    const size = Math.min(1, (spot.size * 5.2) / Math.max(1, spot.glow));
    part("wave").animate(
      [
        { opacity: 0.9, transform: `scale(${size * 0.24})` },
        { opacity: 0, transform: `scale(${size})` },
      ],
      { duration: 780, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
    );
    const letter = spot.element.closest<HTMLElement>(".letter, .echo-i");
    for (const node of letter ? [letter, part("bob")] : []) {
      const down = spot.size * 0.055;
      node.animate(
        [
          { transform: "translateY(0)" },
          { offset: 0.22, transform: `translateY(${down}px)` },
          { offset: 0.55, transform: `translateY(${-down * 0.22}px)` },
          { transform: "translateY(0)" },
        ],
        { composite: "add", duration: 460, easing: "ease-out" }
      );
    }
  };

  /** Sends him to where the scroll says he belongs, if he is not going yet. */
  const update = () => {
    const next = spotAt(spots, scroll() + lead);
    if (!next) {
      return;
    }
    if (next.name !== here?.name) {
      const role = roles[next.name] ?? {};
      const { x, y } = next.at();
      const from = actor.point;
      const isFar =
        Math.hypot(x - from.x, y - from.y) > LOOP_FROM && !actor.isInAir;
      here = next;
      leave(next);
      actor.element.dataset.flying = "";
      actor.go(next, isFar ? role : {});
    }
    actor.follow();
  };

  const measure = () => {
    height = root.clientHeight;
    pageTop = page.getBoundingClientRect().top + scrollY;
    spots = readSpots(page, { height, scroll });
    const same = spots.find(({ name }) => name === here?.name);
    if (same) {
      here = same;
      actor.settleAgain(same);
    }
    update();
  };

  // ---- Start. He is where the still page has him, or flies in.
  height = root.clientHeight;
  pageTop = page.getBoundingClientRect().top + scrollY;
  spots = readSpots(page, { height, scroll });
  here = spotAt(spots, scroll());
  if (here) {
    const still = here.element.querySelector("[data-pingo]");
    if (still) {
      actor.appear(here);
      land();
    } else {
      leave(here);
      actor.enter(here);
    }
  }
  root.dataset.live = "";

  let asked: number | undefined;
  let last = { at: performance.now(), scroll: scroll() };
  let stopped: number | undefined;
  /**
   * Someone who scrolls is already on the way to the next place, and so is he.
   * Once the scroll stops only the place itself counts.
   */
  const follow = () => {
    const now = { at: performance.now(), scroll: scroll() };
    const passed = Math.max(8, now.at - last.at);
    const speed = ((now.scroll - last.scroll) * 1000) / passed;
    const recent = Math.min(1, passed / 180);
    const wanted = clamp(speed * LEAD_SECONDS, -0.42 * height, 0.42 * height);
    lead = passed > STILL_MILLIS ? 0 : lead + (wanted - lead) * recent;
    last = now;
    clearTimeout(stopped);
    stopped = window.setTimeout(() => {
      lead = 0;
      update();
    }, STILL_MILLIS);
  };
  on("scroll", () => {
    follow();
    asked ??= requestAnimationFrame(() => {
      asked = undefined;
      update();
      if (hasLanded) {
        face.look();
      }
      const now = performance.now();
      if (now - awakeAt > AWAKE_EVERY_MILLIS) {
        awakeAt = now;
        if (hasLanded && !roles[here?.name ?? ""]?.holds) {
          face.awake();
        }
      }
    });
  });

  const resized = new ResizeObserver(() => {
    measure();
    ScrollTrigger.refresh();
  });
  resized.observe(page);
  on("resize", measure);

  const media = gsap.matchMedia();
  media.add({ any: "all", wide: WIDE }, () => {
    measure();
  });

  return () => {
    media.revert();
    resized.disconnect();
    for (const end of undo) {
      end();
    }
    clearTimeout(stopped);
    if (asked !== undefined) {
      cancelAnimationFrame(asked);
    }
    actor.stop();
    trail.clear();
    face.dispose();
    for (const node of page.querySelectorAll("[data-here]")) {
      node.removeAttribute("data-here");
    }
    delete root.dataset.live;
    stage.hidden = true;
  };
};

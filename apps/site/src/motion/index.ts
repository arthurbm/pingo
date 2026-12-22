import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Act, Crew } from "./act.ts";
import { makeActor } from "./actor.ts";
import { makeFace } from "./face.ts";
import { clamp } from "./path.ts";
import type { Spot } from "./places.ts";
import { LAST_FLIGHT, readSpots, roles, spotAt } from "./places.ts";
import { makePlay } from "./play.ts";
import { dropped } from "./scenes/dropped.ts";
import { flight } from "./scenes/flight.ts";
import { go } from "./scenes/go.ts";
import { idea } from "./scenes/idea.ts";
import { insist } from "./scenes/insist.ts";
import { off } from "./scenes/off.ts";
import { pile } from "./scenes/pile.ts";
import { work } from "./scenes/work.ts";
import { makeTrail } from "./trail.ts";

gsap.registerPlugin(ScrollTrigger);
// The bar of a phone comes and goes as people scroll. That is no new layout.
ScrollTrigger.config({ ignoreMobileResize: true });

/** What each scene does besides having him there. */
const scenes: readonly ((crew: Crew) => Act)[] = [
  idea,
  off,
  flight,
  pile,
  work,
  dropped,
  insist,
  go,
];

/** The same query as the wide layout in the styles. */
const WIDE = "(min-width: 48em) and (min-aspect-ratio: 1 / 1)";
const AWAKE_EVERY_MILLIS = 4000;
const LOOP_FROM = 380;
/** How long a flight takes, more or less: he leaves that much ahead. */
const LEAD_SECONDS = 0.55;
/** From word to word, as fingers on a piano. */
const HOP = { rise: 0.45, seconds: 0.4 };
/** The scroll has stopped when nothing came for this long. */
const STILL_MILLIS = 140;

/** Whether a pause put all of it to sleep. */
let isAsleep = false;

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
  if (isAsleep) {
    isAsleep = false;
    ScrollTrigger.enable();
  }
  gsap.ticker.wake();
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

  /**
   * Says in the page where he is, and where he has been. The styles of each
   * scene do the rest, so that going back undoes what he did.
   */
  const mark = () => {
    const now = here ? spots.indexOf(here) : -1;
    for (const [index, { element }] of spots.entries()) {
      const isHere = index === now && hasLanded;
      element.toggleAttribute("data-here", isHere);
      element.toggleAttribute("data-comes", index === now && !hasLanded);
      element.toggleAttribute("data-was", index < now || isHere);
    }
  };

  let acts: Act[] = [];

  const leave = (spot: Spot) => {
    // Nobody flies asleep.
    face.awake();
    face.keepSecret(false);
    face.hold(null);
    // Before he goes, he looks where he is going.
    face.lookAt(() => {
      const { x, y } = spot.at();
      return new DOMRect(x, y - scroll(), 1, 1);
    });
    hasLanded = false;
    mark();
  };

  const land = () => {
    if (!here) {
      return;
    }
    const role = roles[here.name] ?? {};
    hasLanded = true;
    mark();
    actor.element.removeAttribute("data-flying");
    face.lookAt(subjectOf(here));
    face.keepSecret(role.secret === true);
    if (role.holds) {
      face.hold(role.holds);
    } else if (role.plays) {
      face.play(role.plays);
    }
    ping(here);
    for (const act of acts) {
      act.onLand?.(here);
    }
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
    const letter = spot.element.closest<HTMLElement>(".letter, .echo-i, h3");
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

  const chosen = (place: Spot) => {
    for (const act of acts) {
      const spot = act.choose?.(place, spots);
      if (spot) {
        return spot;
      }
    }
  };

  /** Where the scroll says that he belongs. */
  const destination = () => {
    const now = spotAt(spots, scroll());
    // He does not run ahead of what he is taking somewhere.
    const isBusy = here?.moves && hasLanded && here.through() < 1;
    const soon = isBusy && lead > 0 ? now : spotAt(spots, scroll() + lead);
    // Where the page stays still there is nothing to run ahead of.
    const place = soon?.stays && now?.stays ? now : soon;
    if (place && here && Math.abs(lead) > 1) {
      // A slower scroll is still going there, and he does not turn around.
      const isBack = lead > 0 ? place.from < here.from : place.from > here.from;
      const isLeft = spots.includes(here) && !chosen(here);
      if (isBack && isLeft) {
        return here;
      }
    }
    return place && (chosen(place) ?? place);
  };

  /** A long way is worth a show, and between words he only hops. */
  const tripTo = (spot: Spot) => {
    const { x, y } = spot.at();
    const from = actor.point;
    const isFar = Math.hypot(x - from.x, y - from.y) > LOOP_FROM;
    if (spot.stays) {
      return HOP;
    }
    // Whoever jumps here wants to be here, and has not followed him.
    const isNext =
      here !== undefined && spots.indexOf(spot) - spots.indexOf(here) === 1;
    if (spot.name === "go") {
      if (!isNext) {
        return {};
      }
      const { matches } = matchMedia(WIDE);
      return { ...roles.go, tour: LAST_FLIGHT[matches ? "wide" : "narrow"] };
    }
    return isFar && !actor.isInAir ? (roles[spot.name] ?? {}) : {};
  };

  const depart = (to: Spot) => {
    const from = here;
    const trip = tripTo(to);
    here = to;
    leave(to);
    actor.element.dataset.flying = "";
    if (!acts.some((act) => act.onLeave?.(from, to))) {
      actor.go(to, trip);
    }
  };

  /** Sends him to where he belongs, if he is not going yet. */
  const update = () => {
    const next = destination();
    if (!next) {
      return;
    }
    if (next.name !== here?.name) {
      depart(next);
    }
    actor.follow();
    if (here?.moves) {
      // What he says goes along with him.
      const { x, y } = here.at();
      const { element, start } = here;
      element.style.transform = `translate(${x - start.x}px, ${y - start.y}px)`;
    }
  };

  const measure = () => {
    height = root.clientHeight;
    pageTop = page.getBoundingClientRect().top + scrollY;
    spots = readSpots(page, { height, scroll });
    const same = spots.find(({ name }) => name === here?.name);
    if (same) {
      here = same;
      actor.settleAgain(same);
      mark();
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

  const crew: Crew = {
    actor,
    face,
    depart: (name) => {
      const spot = spots.find((one) => one.name === name);
      if (spot) {
        here = spot;
        leave(spot);
        actor.element.dataset.flying = "";
      }
      return spot;
    },
    height: () => height,
    here: () => (here ? { landed: hasLanded, spot: here } : null),
    isWide: () => matchMedia(WIDE).matches,
    measure,
    on: (target, kind, listen) => {
      const hear = listen as EventListener;
      target.addEventListener(kind, hear);
      undo.push(() => target.removeEventListener(kind, hear));
    },
    page,
    part,
    scroll,
    toPage: (x, y) => ({ x, y: y + scroll() }),
    update: () => update(),
  };

  /** Out of his place, in a hand or for fun, and he will come back. */
  const games = makePlay(crew, {
    onTaken: () => {
      hasLanded = false;
      mark();
      face.keepSecret(false);
      face.hold(null);
      actor.element.dataset.flying = "";
    },
    ping: () => {
      if (here) {
        ping(here);
      }
    },
  });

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
    const wanted = clamp(speed * LEAD_SECONDS, -0.32 * height, 0.32 * height);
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
      for (const act of acts) {
        act.onScroll?.();
      }
      if (hasLanded) {
        face.look();
      }
      games.onScroll();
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
  // A long text moves the letters around it, in a page of the same height.
  for (const box of page.querySelectorAll(".phone, .computer")) {
    resized.observe(box);
  }
  on("resize", measure);

  const media = gsap.matchMedia();
  media.add({ any: "all", wide: WIDE }, () => {
    // Each layout has its own movement, so a new one starts all of it again.
    const mine = scenes.map((begin) => begin(crew));
    acts = mine;
    measure();
    return () => {
      for (const act of mine) {
        act.stop?.();
      }
    };
  });

  return () => {
    games.stop();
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
    for (const { element } of spots) {
      element.removeAttribute("data-here");
      element.removeAttribute("data-comes");
      element.removeAttribute("data-was");
      element.style.transform = "";
    }
    delete root.dataset.live;
    stage.hidden = true;
    // Nothing moves anymore, so nothing asks for frames either.
    ScrollTrigger.disable();
    isAsleep = true;
    gsap.ticker.sleep();
  };
};

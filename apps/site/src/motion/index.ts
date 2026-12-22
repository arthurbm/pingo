import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Act, Crew } from "./act.ts";
import { makeActor } from "./actor.ts";
import { makeFace } from "./face.ts";
import { makeInk } from "./ink.ts";
import { makeItinerary } from "./itinerary.ts";
import { makeLife } from "./life.ts";
import { makeMarks } from "./marks.ts";
import type { Role, Spot } from "./places.ts";
import { readSpots, roleOf, spotAt } from "./places.ts";
import { makePlay } from "./play.ts";
import { makeReader } from "./reader.ts";
import { makeRipple } from "./ripple.ts";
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
/** He looks where he goes again after this many frames in the air. */
const LOOKS_EVERY = 5;

/** Whether a pause put all of it to sleep. */
let isAsleep = false;

/**
 * Brings the page to life, and returns what makes it the still one again.
 *
 * The page has a life, and each layout has its own inside of it. Whatever
 * begins says to which one it belongs, and a new layout ends the last one
 * before it begins. So there is always one of everything.
 */
export const play = (stage: HTMLElement) => {
  const root = document.documentElement;
  const page = stage.parentElement ?? document.body;
  const life = makeLife();
  const part = (name: string) => {
    const found = stage.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (!found) {
      throw new Error(`The stage has no ${name}`);
    }
    return found;
  };

  stage.hidden = false;
  if (isAsleep) {
    isAsleep = false;
    ScrollTrigger.enable();
  }
  gsap.ticker.wake();

  // ---- The page: how large it is, and where the reader is in it.
  let height = 0;
  let width = 0;
  let pageTop = 0;
  const measurePage = () => {
    height = root.clientHeight;
    width = page.clientWidth;
    pageTop = page.getBoundingClientRect().top + scrollY;
  };
  measurePage();
  const scroll = () => scrollY - pageTop;
  const wide = matchMedia(WIDE);
  const isWide = () => wide.matches;
  const ink = makeInk(page);
  const reader = makeReader(life, {
    height: () => height,
    onRest: () => {
      update();
      for (const act of acts) {
        act.onRest?.();
      }
    },
    scroll,
  });

  // ---- Him: where he belongs, and whether he is there.
  let spots: readonly Spot[] = [];
  let here: Spot | undefined;
  let landedAt: number | undefined;
  let acts: readonly Act[] = [];

  const face = makeFace(life, part("face"), part("secret"));
  const ripple = makeRipple(life, part);
  const marks = makeMarks();
  const trail = makeTrail(life, part("dots"), ink);
  let flown = 0;
  const actor = makeActor({
    onFly: (from) => {
      trail.begin(from);
      flown = 0;
    },
    onLand: () => land(),
    onMove: (point, size) => {
      trail.follow(point, size);
      flown += 1;
      if (flown % LOOKS_EVERY === 0) {
        face.look();
      }
    },
    part,
    screen: () => {
      const top = scroll();
      const { speed } = reader;
      return {
        bottom: top + height,
        height,
        left: 0,
        right: width,
        speed,
        top,
      };
    },
    under: ink.under,
  });
  const itinerary = makeItinerary({
    buttonEnd: () => {
      const [button] = page.querySelectorAll("[data-main-button]");
      return (button?.getBoundingClientRect().bottom ?? 0) + scroll();
    },
    chosen: (wanted, among) => {
      for (const act of acts) {
        const spot = act.choose?.(wanted, among);
        if (spot) {
          return spot;
        }
      }
    },
    height: () => height,
    isWide,
    point: () => actor.point,
    reader,
    scroll,
  });
  const mark = () => marks.set(spots, here, landedAt !== undefined);

  const roleAt = (spot: Spot) => {
    for (const act of acts) {
      const role = act.roleAt?.(spot);
      if (role) {
        return role;
      }
    }
    return roleOf(spot.name);
  };

  /** What there is to look at from a place. */
  const subjectOf = ({ scene }: Spot, { looks }: Role) => {
    const subject = looks
      ? [...scene.querySelectorAll(looks)].find(
          (node) => node.getClientRects().length > 0
        )
      : undefined;
    return subject && (() => subject.getBoundingClientRect());
  };

  /** He is in nobody's place: on his way, in a hand or showing off. */
  const goes = () => {
    landedAt = undefined;
    mark();
    face.keepSecret(false);
    face.hold(null);
    actor.element.dataset.flying = "";
  };
  const leave = (spot: Spot) => {
    here = spot;
    // Nobody flies asleep.
    face.awake();
    goes();
    // Before he goes, he looks where he is going.
    face.lookAt(() => {
      const { x, y } = spot.at();
      return new DOMRect(x, y - scroll(), 1, 1);
    });
  };
  /** He is there. `isNews` when somebody saw him come. */
  const land = (isNews = true) => {
    if (!here) {
      return;
    }
    const spot = here;
    const role = roleAt(spot);
    const { holds, plays, secret } = role;
    landedAt = performance.now();
    mark();
    actor.element.removeAttribute("data-flying");
    face.lookAt(subjectOf(spot, role));
    face.keepSecret(secret === true);
    if (holds) {
      face.hold(holds);
    } else if (plays) {
      face.play(plays);
    }
    if (isNews) {
      ripple(spot);
    }
    for (const act of acts) {
      act.onLand?.(spot);
    }
    // By then somebody saw him here, and he may be late for the next place.
    life.later(itinerary.staysFor(spot) * 1000 + 20, () => {
      if (here === spot) {
        update();
      }
    });
  };
  const depart = (to: Spot) => {
    const from = here;
    const trip = itinerary.tripTo(spots, to, {
      from,
      isInAir: actor.isInAir,
    });
    leave(to);
    if (!acts.some((act) => act.onLeave?.(from, to))) {
      actor.go(to, trip);
    }
  };

  const nextPlace = () =>
    itinerary.next(spots, {
      arrives: actor.arrives,
      here,
      landed:
        landedAt === undefined
          ? undefined
          : (performance.now() - landedAt) / 1000,
    });
  /** Also when it is the same place: on the way there he lost his ride. */
  const resume = () => {
    const next = nextPlace() ?? here;
    if (next) {
      depart(next);
    }
  };

  /** Sends him to where he belongs, if he is not going yet. */
  const update = () => {
    const next = nextPlace();
    if (next && next.name !== here?.name) {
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

  /** Reads the page again. He stays where he is, wherever that is now. */
  const measure = () => {
    measurePage();
    ink.forget();
    spots = readSpots(page, { height, scroll });
    const same = spots.find(({ name }) => name === here?.name);
    if (same) {
      here = same;
      actor.settleAgain(same);
      mark();
    }
    for (const act of acts) {
      act.onMeasure?.();
    }
    update();
  };

  /** Another layout: he is in it at once, whatever he was doing. */
  const place = () => {
    measurePage();
    ink.forget();
    spots = readSpots(page, { height, scroll });
    here = spotAt(spots, scroll());
    if (here && actor.appear(here)) {
      land(false);
    }
  };

  const crew: Omit<Crew, "life"> = {
    actor,
    depart: (name) => {
      const spot = spots.find((one) => one.name === name);
      if (spot) {
        leave(spot);
      }
      return spot;
    },
    face,
    height: () => height,
    here: () => (here ? { landed: landedAt !== undefined, spot: here } : null),
    ink,
    isWide,
    measure,
    page,
    part,
    reader,
    resume,
    scroll,
    update,
  };

  // ---- Start. He is where the still page has him, or flies in.
  spots = readSpots(page, { height, scroll });
  here = spotAt(spots, scroll());
  if (here?.element.querySelector("[data-pingo]")) {
    actor.appear(here);
    land(false);
  } else if (here) {
    leave(here);
    actor.enter(here);
  }
  root.dataset.live = "";

  const games = makePlay(
    { ...crew, life },
    { onTaken: goes, ping: () => here && ripple(here) }
  );

  let asked: number | undefined;
  let awakeAt = 0;
  life.on(
    window,
    "scroll",
    () => {
      reader.follow();
      asked ??= requestAnimationFrame(() => {
        asked = undefined;
        update();
        for (const act of acts) {
          act.onScroll?.();
        }
        games.onScroll();
        const now = performance.now();
        if (now - awakeAt > AWAKE_EVERY_MILLIS) {
          awakeAt = now;
          if (landedAt !== undefined && !roleOf(here?.name).holds) {
            face.awake();
          }
        }
      });
    },
    { passive: true }
  );

  const resized = new ResizeObserver(() => {
    measure();
    ScrollTrigger.refresh();
  });
  resized.observe(page);
  // A long text moves the letters around it, in a page of the same height.
  for (const box of page.querySelectorAll(".phone, .computer")) {
    resized.observe(box);
  }
  life.on(window, "resize", measure);

  let isFirst = true;
  const media = gsap.matchMedia();
  media.add({ any: "all", wide: WIDE }, () => {
    const layout = makeLife();
    if (!isFirst) {
      place();
    }
    isFirst = false;
    acts = scenes.map((begin) => begin({ ...crew, life: layout }));
    measure();
    return () => {
      acts = [];
      layout.end();
    };
  });

  return () => {
    media.revert();
    resized.disconnect();
    if (asked !== undefined) {
      cancelAnimationFrame(asked);
    }
    life.end();
    actor.stop();
    marks.clear();
    delete root.dataset.live;
    stage.hidden = true;
    // Nothing moves anymore, so nothing asks for frames either.
    ScrollTrigger.disable();
    isAsleep = true;
    gsap.ticker.sleep();
  };
};

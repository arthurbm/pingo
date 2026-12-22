import { guide } from "../../guide.ts";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { makeCourier } from "../courier.ts";
import { OUT } from "../curves.ts";

const TYPING_MILLIS = 700;
/** It takes at least this long to see something leave and land. */
const SHORTEST_SECONDS = { across: 0.95, down: 1.1 };
/** Somebody who has been going for this long reads on, and does not stop. */
const READS_ON_SECONDS = 0.5;
/** Faster than this, in screens a second, nobody could follow a plane. */
const TOO_FAST = 0.95;
/** Slower than this he waits with the sheet, and does not run ahead. */
const SLOW = 0.25;
/** A paper that is higher than this on the screen is about to be read. */
const HIGH = 0.42;
/** And one that is not lower than this will be there as the plane comes. */
const COMING = 1.4;

/**
 * The text of the visitor becomes a plane, and Pingo flies it from the phone to
 * the computer. It is there before he leaves: this only shows how it went. What
 * nobody sent never flies, and is never on the computer.
 *
 * Before anybody writes, he shows it once with the example. That waits until
 * the reader stops with both devices on the screen, or reads on slowly enough
 * to see all of it. Whoever goes past finds it delivered.
 */
export const flight = (crew: Crew): Act => {
  const { actor, face, height, here, isWide, life, page, reader, scroll } =
    crew;
  const [form] = all(page, "[data-write]");
  const [paper] = form ? all(form, ".paper") : [];
  const field = form?.querySelector("textarea");
  const [say] = all(page, ".flight-say");
  const [arrived] = all(page, "[data-arrived]");
  const [computer] = all(page, ".computer");
  const landing = arrived?.closest<HTMLElement>(".paper");
  const place = computer?.parentElement;
  if (
    !(form && paper && field && say && arrived && landing && computer && place)
  ) {
    return {};
  }
  const courier = makeCourier(crew);
  const boxOf = (element: HTMLElement) => element.getBoundingClientRect();
  const isSeen = (element: HTMLElement, inside = 0) => {
    const { bottom, top } = boxOf(element);
    return bottom > inside && top < height();
  };
  const isSent = () => form.dataset.sent !== undefined;
  /** Whether what is in the phone is the visitor's, and not sent yet. */
  const isDraft = () => form.dataset.theirs !== undefined && !isSent();
  /** Whether nobody has to be shown how it works anymore. */
  const isKnown = () => form.dataset.known !== undefined;
  /** Whether the paper of the computer has something to show already. */
  let isThere = false;
  /** Whether the visitor is writing, and he watches. */
  let isWatching = false;
  let endRest: (() => void) | undefined;

  const show = (isShown: boolean) => {
    isThere = isShown;
    landing.toggleAttribute("data-awaited", !isShown);
  };
  /** Shows it without a plane, so it comes up by itself. */
  const deliver = () => {
    if (isThere || isDraft()) {
      return;
    }
    show(true);
    life.runs(
      landing.animate([{ opacity: 0, translate: "0 0.6rem" }, { opacity: 1 }], {
        duration: 220,
        easing: OUT,
      })
    );
  };
  /** Whether he still has to show how it works. */
  const isPending = () =>
    !(isThere || isKnown() || isSent() || isDraft() || courier.errand);

  /** Everybody goes along with the plane. */
  const follow = () => {
    const seen = visualViewport?.height ?? height();
    const { bottom, top } = boxOf(computer);
    const isBelow = top > seen * 0.62 || bottom > seen * 1.3;
    // The letter he lands on, which stands on the computer.
    const isAbove = boxOf(place).top < 0;
    if (isBelow || isAbove) {
      guide.run(() =>
        place.scrollIntoView({ behavior: "smooth", block: "end" })
      );
    }
  };

  const send = (isAsked: boolean) => {
    isWatching = false;
    const goal = crew.depart("there");
    const hasLeft = guide.watch();
    courier.send({
      around: say,
      from: { letters: field, paper },
      isAsked,
      onArrive: () => {
        form.dataset.known = "";
        // He jumps out over the edge, and up to his letter.
        const spot = here()?.spot ?? goal;
        if (spot) {
          actor.go(spot, {
            rise: 0.6,
            seconds: reader.speed > 0 ? 0.3 : 0.5,
          });
        }
      },
      onEnd: () => {
        show((isKnown() || isSent()) && !isDraft());
        paper.removeAttribute("data-gone");
      },
      onFolded: () => {
        if (isAsked && !hasLeft()) {
          follow();
        }
      },
      onLeave: () => paper.setAttribute("data-gone", ""),
      text: arrived.textContent ?? "",
      to: { letters: arrived, paper: landing },
    });
    show(false);
  };

  /** Somebody stopped here, and can see all of it. */
  const offer = () => {
    if (!isPending() || actor.isHeld || !reader.isResting) {
      return;
    }
    const target = boxOf(landing);
    const isInView = target.top > 0 && target.bottom < height() * 1.01;
    if (isInView && isSeen(paper, height() * (isWide() ? 0.3 : 0.1))) {
      send(false);
    }
  };

  life.on(form, "carried" as "submit", () => {
    if (matchMedia("(pointer: coarse)").matches) {
      // The keyboard goes away, because it covers the computer.
      field.blur();
    }
    send(true);
  });
  life.on(form, "nothing" as "submit", () => {
    if (here()?.landed) {
      face.play("blocked");
      actor.hop(0.7);
    }
  });
  /** Somebody wants to write, so nothing takes them or their text away. */
  const watch = () => {
    // The next one can be read while the last one still flies.
    paper.removeAttribute("data-gone");
    form.dataset.known = "";
    if (courier.errand?.isAsked) {
      return;
    }
    if (!isWatching) {
      isWatching = true;
      courier.cancel();
      crew.update();
    }
  };
  life.on(field, "focus", watch);
  life.on(field, "blur", () => {
    isWatching = false;
    if (!courier.errand) {
      deliver();
    }
  });
  life.on(field, "input", () => {
    watch();
    if (isDraft()) {
      show(false);
    }
    if (here()?.landed && here()?.spot.name === "here") {
      face.hold("writing");
      endRest?.();
      endRest = life.later(TYPING_MILLIS, () => face.hold(null));
    }
  });

  // Whoever is past it already finds it delivered.
  show(
    isSent() ||
      (!isDraft() && (isKnown() || boxOf(landing).bottom < height() * HIGH))
  );
  life.onEnd(() => landing.removeAttribute("data-awaited"));

  /** For somebody who reads on beside both of them: it has to be quick. */
  const offerInPassing = (bottom: number) => {
    const { goesFor, speed } = reader;
    if (
      isWide() &&
      goesFor > READS_ON_SECONDS &&
      speed > 0 &&
      speed < height() * TOO_FAST &&
      bottom < height() * COMING &&
      bottom / speed > SHORTEST_SECONDS.across &&
      isSeen(paper) &&
      !actor.isHeld
    ) {
      send(false);
    }
  };

  return {
    choose: (next, spots) => {
      const named = (name: "here" | "there") =>
        spots.find((spot) => spot.name === name);
      if (courier.errand) {
        // Nobody calls him away from a trip that can still be seen.
        const isWatched = courier.errand.isAsked
          ? guide.isOn || isSeen(paper) || isSeen(landing)
          : isSeen(landing, height() * 0.06);
        return isWatched ? named("there") : undefined;
      }
      const isHere = next.name === "here" || next.name === "there";
      if (!isHere) {
        return;
      }
      const writing = named("here");
      const waits =
        isWatching ||
        (isWide() && isPending() && reader.speed < height() * SLOW);
      if (waits && writing && isSeen(writing.element)) {
        return writing;
      }
      // Both are on the screen, so he is where there is something to see.
      if (isWide() && isThere) {
        return named("there");
      }
    },
    onLand: offer,
    onLeave: (from, to) => {
      if (courier.errand) {
        if (to.name === "there") {
          return true;
        }
        courier.letGo();
        return false;
      }
      const isAhead = to.from > (from?.from ?? 0);
      if (
        to.name === "there" &&
        isAhead &&
        !isWide() &&
        reader.goesFor > READS_ON_SECONDS &&
        isPending() &&
        isSeen(paper)
      ) {
        // One is under the other, so it has to leave before both are in view.
        const feet = to.at().y - scroll() - to.size;
        if (feet > Math.max(0, reader.speed) * SHORTEST_SECONDS.down) {
          send(false);
          return true;
        }
      }
      return false;
    },
    onMeasure: courier.measure,
    onRest: offer,
    onScroll: () => {
      if (isThere || courier.errand || isDraft()) {
        return;
      }
      const { bottom } = boxOf(landing);
      if (bottom < height() * HIGH) {
        deliver();
      } else if (isPending()) {
        offerInPassing(bottom);
      }
    },
    roleAt: ({ name }) =>
      // There is nothing to be glad about yet.
      name === "there" && !isThere ? { looks: ".phone" } : undefined,
  };
};

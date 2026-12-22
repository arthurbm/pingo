import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { makeCourier } from "../courier.ts";

const TYPING_MILLIS = 700;
/** It takes at least this long to see something leave and land. */
const SHORTEST_SECONDS = 1.1;

const isSeen = (element: HTMLElement, inside = 0) => {
  const { bottom, top } = element.getBoundingClientRect();
  return bottom > inside && top < innerHeight;
};

/**
 * The text of the visitor becomes a plane, and Pingo flies it from the phone to
 * the computer. It is there before he leaves: this only shows how it went. What
 * nobody sent never flies, and is never on the computer.
 */
export const flight = (crew: Crew): Act => {
  const { actor, face, height, here, isWide, life, page, reader, scroll } =
    crew;
  const { update } = crew;
  const [form] = all(page, "[data-write]");
  const [paper] = form ? all(form, ".paper") : [];
  const field = form?.querySelector("textarea");
  const [arrived] = all(page, "[data-arrived]");
  const [computer] = all(page, ".computer");
  const landing = arrived?.closest<HTMLElement>(".paper");
  const place = computer?.parentElement;
  if (!(form && paper && field && arrived && landing && computer && place)) {
    return {};
  }
  const courier = makeCourier(crew);
  /** Whether what is in the phone is the visitor's, and not sent yet. */
  const isDraft = () =>
    form.dataset.theirs !== undefined && form.dataset.sent === undefined;
  const isSent = () => form.dataset.sent !== undefined;
  /** Whether the paper of the computer has something to show already. */
  let isThere = false;
  /** Whether the visitor is writing, and he watches. */
  let isWatching = false;
  let endRest: (() => void) | undefined;

  const show = () => landing.toggleAttribute("data-awaited", !isThere);
  const deliver = () => {
    isThere = !isDraft();
    show();
  };

  /** Everybody goes along with the plane, unless they went somewhere else. */
  const guide = () => {
    const seen = visualViewport?.height ?? innerHeight;
    const { bottom, top } = computer.getBoundingClientRect();
    const isBelow = top > seen * 0.62 || bottom > seen * 1.3;
    // The letter he lands on, which stands on the computer.
    const isAbove = place.getBoundingClientRect().top < 0;
    if (isBelow || isAbove) {
      reader.takeTo(place);
    }
  };

  const send = (isAsked: boolean) => {
    isWatching = false;
    const goal = crew.depart("there");
    const hasLeft = reader.leaves();
    courier.send({
      from: { letters: field, paper },
      isAsked,
      onArrive: () => {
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
        deliver();
        paper.removeAttribute("data-gone");
      },
      onFolded: () => {
        if (isAsked && !hasLeft()) {
          guide();
        }
      },
      onLeave: () => paper.setAttribute("data-gone", ""),
      text: arrived.textContent ?? "",
      to: { letters: arrived, paper: landing },
    });
    isThere = false;
    show();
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
  const watch = () => {
    if (courier.errand && !courier.errand.isAsked) {
      // Somebody wants to write, so the example gives way.
      courier.cancel();
    }
    if (!(isWatching || courier.errand)) {
      isWatching = true;
      update();
    }
  };
  life.on(field, "focus", watch);
  life.on(field, "blur", () => {
    isWatching = false;
  });
  life.on(field, "input", () => {
    watch();
    // The next one can be read while the last one still flies.
    paper.removeAttribute("data-gone");
    if (isDraft()) {
      deliver();
    }
    if (here()?.landed && here()?.spot.name === "here") {
      face.hold("writing");
      endRest?.();
      endRest = life.later(TYPING_MILLIS, () => face.hold(null));
    }
  });

  // Whoever is past it already finds it delivered.
  isThere =
    isSent() ||
    (!isDraft() && computer.getBoundingClientRect().top < innerHeight / 2);
  show();
  life.onEnd(() => landing.removeAttribute("data-awaited"));

  return {
    choose: (next, spots) => {
      const named = (name: "here" | "there") =>
        spots.find((spot) => spot.name === name);
      if (courier.errand) {
        // Nobody calls him away from a trip that can still be seen.
        const isWatched = courier.errand.isAsked
          ? reader.isTaken || isSeen(paper) || isSeen(landing)
          : isSeen(landing, height() * 0.06);
        return isWatched ? named("there") : undefined;
      }
      const isHere = next.name === "here" || next.name === "there";
      if (!isHere) {
        return;
      }
      const writing = named("here");
      if (isWatching && writing && isSeen(writing.element)) {
        return writing;
      }
      // Both are on the screen, so he is where there is something to see.
      if (isWide() && isThere) {
        return named("there");
      }
    },
    onLeave: (from, to) => {
      if (courier.errand) {
        if (to.name === "there") {
          return true;
        }
        courier.letGo();
        return false;
      }
      const isAhead = to.from > (from?.from ?? 0);
      if (isThere || isDraft() || !isAhead) {
        return false;
      }
      if (to.name === "there" && isSeen(paper)) {
        const feet = to.at().y - scroll() - to.size;
        if (feet > Math.max(0, reader.speed) * SHORTEST_SECONDS) {
          // Nobody wrote anything, so he shows it once with the example.
          send(false);
          return true;
        }
      }
      if (
        to.name !== "there" &&
        landing.getBoundingClientRect().top < innerHeight
      ) {
        // He goes on without having shown it, so it is there already.
        deliver();
      }
      return false;
    },
    onLand: ({ name }) => {
      if (name === "there" && !courier.errand) {
        deliver();
      }
    },
    onMeasure: courier.measure,
    roleAt: ({ name }) =>
      // There is nothing to be glad about yet.
      name === "there" && !isThere ? { looks: ".phone" } : undefined,
  };
};

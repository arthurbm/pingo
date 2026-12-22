import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { makeCourier } from "../courier.ts";

const TYPING_MILLIS = 700;
const FOLDED_MILLIS = 420;

const isSeen = (element: HTMLElement, inside = 0) => {
  const { bottom, top } = element.getBoundingClientRect();
  return bottom > inside && top < innerHeight;
};

/**
 * The text of the visitor becomes a plane, and Pingo flies it from the phone to
 * the computer. It is there before he leaves: this only shows how it went.
 */
export const flight = (crew: Crew): Act => {
  const { actor, face, here, isWide, on, page, update } = crew;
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
  /** Whether the paper of the computer has something to show already. */
  let isThere = false;
  /** Whether the visitor is writing, and he watches. */
  let isWatching = false;
  let rests: number | undefined;
  let follows: number | undefined;

  const wait = (isAwaited: boolean) =>
    landing.toggleAttribute("data-awaited", isAwaited);

  const send = () => {
    isThere = true;
    isWatching = false;
    const goal = crew.depart("there");
    courier.send(arrived.textContent ?? "", {
      from: { letters: field, paper },
      isWide: isWide(),
      onArrive: () => {
        // He jumps out over the edge, and up to his letter.
        const spot = here()?.spot ?? goal;
        if (spot) {
          actor.go(spot);
        }
      },
      onEnd: () => {
        wait(false);
        paper.removeAttribute("data-gone");
      },
      onLeave: () => paper.setAttribute("data-gone", ""),
      to: { letters: arrived, paper: landing },
    });
    wait(true);
  };

  on(form, "carried" as "submit", () => {
    const isTouch = matchMedia("(pointer: coarse)").matches;
    if (isTouch) {
      // The keyboard goes away, because it covers the computer.
      field.blur();
    }
    send();
    const box = computer.getBoundingClientRect();
    const isBelow =
      box.top > innerHeight * 0.62 || box.bottom > innerHeight * 1.3;
    // The letter he lands on, which stands on the computer.
    const isAbove = place.getBoundingClientRect().top < 0;
    if (isBelow || isAbove) {
      // First the sheet becomes a plane, and then everybody follows it.
      clearTimeout(follows);
      follows = window.setTimeout(
        () => place.scrollIntoView({ behavior: "smooth", block: "end" }),
        FOLDED_MILLIS
      );
    }
  });
  on(form, "nothing" as "submit", () => {
    if (here()?.landed) {
      face.play("blocked");
      actor.hop(0.7);
    }
  });
  const watch = () => {
    if (!(isWatching || courier.isAway)) {
      isWatching = true;
      update();
    }
  };
  on(field, "focus", watch);
  on(field, "input", () => {
    watch();
    if (here()?.landed && here()?.spot.name === "here") {
      face.hold("writing");
      clearTimeout(rests);
      rests = window.setTimeout(() => face.hold(null), TYPING_MILLIS);
    }
  });

  // Whoever is past it already finds it delivered.
  isThere = computer.getBoundingClientRect().top < innerHeight / 2;
  wait(!isThere);
  return {
    choose: (next, spots) => {
      if (courier.isAway) {
        // Nobody calls him away from a trip that can still be seen.
        return isSeen(landing, innerHeight * 0.12)
          ? spots.find((spot) => spot.name === "there")
          : undefined;
      }
      const isHere = next.name === "here" || next.name === "there";
      if (!(isHere && isWide())) {
        return;
      }
      // Both are on the screen, so he is where there is something to see.
      if (isWatching || isThere) {
        const name = isWatching ? "here" : "there";
        return spots.find((spot) => spot.name === name);
      }
    },
    onLand: (spot) => {
      if (spot.name === "there") {
        isThere = true;
        if (!courier.isAway) {
          wait(false);
        }
      }
    },
    onLeave: (from, to) => {
      if (courier.isAway) {
        if (to.name === "there") {
          return true;
        }
        courier.letGo();
        return false;
      }
      const isAhead = to.from > (from?.from ?? 0);
      if (to.name === "there" && isAhead && !isThere && isSeen(paper)) {
        // Nobody wrote anything, so he shows it once with the example.
        send();
        return true;
      }
      if (isAhead && to.name === "same") {
        isThere = true;
        wait(false);
      }
      return false;
    },
    stop: () => {
      clearTimeout(rests);
      clearTimeout(follows);
      courier.cancel();
      wait(false);
    },
  };
};

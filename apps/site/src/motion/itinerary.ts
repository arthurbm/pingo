import type { Trip } from "./actor.ts";
import type { Point } from "./path.ts";
import { clamp, mix, secondsFor } from "./path.ts";
import type { Spot } from "./places.ts";
import { isEcho, LAST_FLIGHT, roleOf, spotAt } from "./places.ts";
import type { Reader } from "./reader.ts";

/** A way at least this long is worth a show. */
const LOOP_FROM = 380;
/** From word to word, as fingers on a piano. */
const HOP = { quick: 0.22, rise: 0.45, slow: 0.4 };
/** This many screens a second is reading on, without a stop. */
const READING_ON = 0.7;
/** How much shorter a way gets for someone who reads on. */
const HURRY = 0.68;
/** He gathers himself for about this long before he goes. */
const GATHERS = 0.1;
/** Quicker than this nobody sees him fly. */
const SHORTEST = 0.36;
/** A scroll is never even. Where he already goes may be this low, in screens. */
const STILL_NEAR = 1.2;
/** A loop takes at least this long, or it is only a twitch. */
const LOOPS_FROM_SECONDS = 0.55;

export interface Now {
  /** Seconds until he is where he goes, if he is in the air. */
  readonly arrives: number;
  readonly here: Spot | undefined;
  /** Seconds since he landed. */
  readonly landed: number | undefined;
}

/**
 * Decides where he goes and how long it takes. The place comes from the scroll
 * alone. The time comes from the reader: he only goes where he can stand for a
 * while before they leave, and once he is there he stays for that while.
 */
export const makeItinerary = ({
  buttonEnd,
  chosen,
  height,
  isWide,
  point,
  reader,
  scroll,
}: {
  /** Where the last button of the page ends. */
  readonly buttonEnd: () => number;
  /** Another place that a scene wants instead of this one. */
  readonly chosen: (place: Spot, spots: readonly Spot[]) => Spot | undefined;
  readonly height: () => number;
  readonly isWide: () => boolean;
  /** Where he is. */
  readonly point: () => Point;
  readonly reader: Reader;
  readonly scroll: () => number;
}) => {
  /** Where the feet of a place are on the screen, once the page is there. */
  const feetAt = (spot: Spot, at = scroll()) =>
    // What stays still on the screen does so wherever the page is.
    spot.at().y - (spot.stays ? scroll() : at);

  /** Whether all of him would be on the screen, with some room. */
  const isSeen = (spot: Spot, at = scroll(), room = 0) => {
    const feet = feetAt(spot, at);
    return feet > spot.size + room && feet < height() - room * 0.3;
  };

  /** From 0, for someone who stopped, to 1, for someone who reads on. */
  const hurry = () => clamp(Math.abs(reader.speed) / height() / READING_ON);

  /** How long he has to be somewhere, so that people see that he is. */
  const staysFor = (spot: Spot) =>
    roleOf(spot.name).rests ?? (isEcho(spot.name) ? 0.17 : 0.3);

  const secondsTo = (spot: Spot) => {
    if (isEcho(spot.name)) {
      return mix(HOP.slow, HOP.quick, hurry());
    }
    const { seconds } = roleOf(spot.name);
    const at = scroll() + reader.speed * 0.4;
    const from = point();
    const natural =
      seconds ??
      // The part that the screen scrolls by itself is no way to fly.
      secondsFor(
        { x: from.x, y: from.y - scroll() },
        { x: spot.at().x, y: feetAt(spot, at) }
      );
    const hurried = natural * mix(1, HURRY, hurry());
    if (reader.speed <= 0 || spot.stays) {
      return hurried;
    }
    // Late is worse than quick: he is there while it can still be seen.
    const left = (feetAt(spot) - spot.size) / reader.speed;
    return clamp(left - GATHERS - staysFor(spot), SHORTEST, hurried);
  };

  /** Whether a place that is further down is on the screen by then. */
  const isReached = (spot: Spot, at: number, edge = 0.98) =>
    feetAt(spot, at) < height() * edge && feetAt(spot) > spot.size;

  /** The next place where he can stand before the reader has left it. */
  const inTime = (spots: readonly Spot[], soon: Spot, here: Spot) => {
    const { lead, speed } = reader;
    let index = spots.indexOf(soon);
    while (speed > 0 && index < spots.length - 1) {
      const spot = spots[index];
      const next = spots[index + 1];
      if (!(spot && next) || spot === here) {
        break;
      }
      const lands = scroll() + speed * (secondsTo(spot) + GATHERS);
      const leaves = Math.min(
        next.from - (spot.stays && next.stays ? 0 : lead),
        spot.stays ? Number.POSITIVE_INFINITY : spot.at().y - spot.size
      );
      const hasTime = (leaves - lands) / speed >= staysFor(spot);
      const isNextNear = isReached(
        next,
        scroll() + speed * (secondsTo(next) + GATHERS)
      );
      if (hasTime || !isNextNear) {
        break;
      }
      index += 1;
    }
    return spots[index] ?? soon;
  };

  /** Where the scroll alone says that he belongs. */
  const byScroll = (spots: readonly Spot[], { here, landed }: Now) => {
    const { lead } = reader;
    const now = spotAt(spots, scroll());
    // He does not run ahead of what he is taking somewhere.
    const isBusy = here?.moves && landed !== undefined && here.through() < 1;
    const ahead = isBusy && lead > 0 ? now : spotAt(spots, scroll() + lead);
    // Where the page stays still there is nothing to run ahead of.
    return ahead?.stays && now?.stays ? now : ahead;
  };

  /** Whoever just came stays a while, and whoever is about to come does. */
  const isSettled = (here: Spot, { arrives, landed }: Now) =>
    landed === undefined
      ? isSeen(here, scroll() + reader.speed * arrives, height() * 0.06)
      : landed < staysFor(here) && isSeen(here);

  /**
   * He is further than the scroll says, because he ran ahead. He does not turn
   * around for someone who only got slower, and stays with someone who stopped,
   * as long as they see him there.
   */
  const turningBack = (
    spots: readonly Spot[],
    soon: Spot,
    here: Spot,
    { arrives, landed }: Now
  ) => {
    const { heading, lead, speed } = reader;
    if (Math.abs(lead) > 1) {
      // What he skipped a place for is only on the screen when he gets there.
      const isComing =
        speed > 0 &&
        landed === undefined &&
        isReached(here, scroll() + speed * arrives, STILL_NEAR);
      return isComing || isSeen(here, scroll() + lead) ? here : soon;
    }
    const now = spotAt(spots, scroll());
    const steps = now ? Math.abs(spots.indexOf(here) - spots.indexOf(now)) : 0;
    const isNear = steps === 1 && isSeen(here, scroll(), height() * 0.1);
    return heading !== 0 && isNear ? here : soon;
  };

  /** Whoever jumps to the end wants to be there, and has not followed him. */
  const lastTrip = (
    spots: readonly Spot[],
    from: Spot | undefined,
    seconds: number
  ): Trip =>
    from !== undefined && spots.indexOf(from) >= spots.length - 4
      ? {
          // On a wide screen he shows off beside the button.
          below: isWide() ? undefined : buttonEnd(),
          seconds: roleOf("go").seconds ?? seconds,
          tour: LAST_FLIGHT[isWide() ? "wide" : "narrow"],
        }
      : {};

  return {
    next: (spots: readonly Spot[], state: Now): Spot | undefined => {
      const { here } = state;
      const { heading } = reader;
      const soon = byScroll(spots, state);
      const picked = soon && chosen(soon, spots);
      if (!soon || picked || !(here && spots.includes(here))) {
        return picked ?? soon;
      }
      if (isSettled(here, state)) {
        return here;
      }
      const isBack =
        heading > 0 ? soon.from < here.from : soon.from > here.from;
      const place = isBack
        ? turningBack(spots, soon, here, state)
        : inTime(spots, soon, here);
      return chosen(place, spots) ?? place;
    },
    /** How long somebody has to see him there before he goes on. */
    staysFor,
    /** A long way is worth a show, and between words he only hops. */
    tripTo: (
      spots: readonly Spot[],
      spot: Spot,
      { from, isInAir }: { from: Spot | undefined; isInAir: boolean }
    ): Trip => {
      const seconds = secondsTo(spot);
      if (isEcho(spot.name)) {
        return { rise: HOP.rise, seconds };
      }
      if (spot.name === "go") {
        return isInAir ? {} : lastTrip(spots, from, seconds);
      }
      const { x, y } = spot.at();
      const at = point();
      const isFar = Math.hypot(x - at.x, y - at.y) > LOOP_FROM;
      const isSlow = seconds >= LOOPS_FROM_SECONDS;
      const loops =
        isFar && isSlow && !isInAir ? (roleOf(spot.name).loops ?? 0) : 0;
      return { loops, seconds };
    },
  };
};

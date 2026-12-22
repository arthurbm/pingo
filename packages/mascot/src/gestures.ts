/**
 * Everything Pingo's face can do, by name, with its times in seconds. How each
 * one looks is in `live/`, which loads later. `rest` is his still face.
 *
 * - `still`: from here on the pose does not change, so nothing is drawn.
 * - `lasts`: it answers something and goes away by itself.
 * - `starts`: skips the beginning, so the answer is immediate.
 * - `calm`: the one moment that stands for it with reduced motion.
 */
interface Timing {
  readonly calm: number;
  readonly lasts?: number;
  readonly starts?: number;
  readonly still: number;
}

export const gestures = {
  /** A save failed: a flinch, then an exclamation mark. */
  blocked: { calm: 0.92, still: 0.92 },
  /** Winks. */
  copied: { calm: 0.52, lasts: 1.5, still: 1.5 },
  /** Jumps for joy. Only for something rare. */
  done: { calm: 0.7, lasts: 2.1, still: 2.1 },
  /** One circuit on his plane. */
  flight: { calm: 0, lasts: 2.1, still: 2.1 },
  /** Looks at something that moved on the page, and back. */
  glance: { calm: 0, lasts: 1.1, still: 1.1 },
  /** Blinks, looks around and, once, leans in. */
  idle: { calm: 0, still: Number.POSITIVE_INFINITY },
  /** Waits, or found nothing: one sigh. */
  look: { calm: 0, still: 2.7 },
  /** Yawns and takes exactly three breaths, so it ends where it rests. */
  nap: { calm: 0, still: 12.6 },
  rest: { calm: 0, still: 0 },
  /** Nods and hops. */
  saved: { calm: 1.6, lasts: 1.6, starts: 0.12, still: 1.6 },
  /** Out of reach: one sigh under a crossed cloud. */
  waiting: { calm: 0, still: 2.7 },
  /** Follows a plane twice, while a send takes long. */
  working: { calm: 0, still: 7.4 },
  /** Writes one line with a pencil. */
  writing: { calm: 1.3, still: 2.55 },
} as const satisfies Record<string, Timing>;

export type Gesture = keyof typeof gestures;

export const gestureNames = Object.keys(gestures) as Gesture[];

export const timingOf = (gesture: Gesture): Timing => gestures[gesture];

import { ALLOW_PATH } from "@pingo/domain";
import { AppRoute } from "#routes";

/** Away for this long, the phone starts a new private **Note**. */
const FRESH_AFTER_MILLIS = 15 * 60 * 1000;

/**
 * Where one pane fills the screen. A narrow window on a computer, or large text
 * there, is no phone: whoever has a mouse finds the grid.
 */
export const PHONE = "(width < 48rem) and (not (pointer: fine))";
const phone = matchMedia(PHONE);

/** When and where a person comes back. */
export interface Situation {
  readonly now: number;
  readonly onPhone: boolean;
}

export const situation = (now: number): Situation => ({
  now,
  onPhone: phone.matches,
});

export interface Caret {
  readonly end: number;
  readonly field: "body" | "title";
  /** How far the text was scrolled. */
  readonly scroll: number;
  readonly start: number;
}

/** The **Note** a person had open and where they were in it. */
export interface LastPlace {
  readonly caret: Caret | undefined;
  readonly id: string;
  /** `capture` is the opening editor. `edit` and `read` came from the list. */
  readonly kind: "capture" | "edit" | "read";
  /** When the app was last in front of them. */
  readonly seenAt: number;
}

/**
 * What a person coming back finds: a new private **Note**, the same one, or the
 * same one paused until they say whether to go on with it.
 */
export type Return = "ask" | "fresh" | "resume";

type Left = Pick<LastPlace, "kind" | "seenAt">;

const isFresh = ({ kind, seenAt }: Left, { now, onPhone }: Situation) =>
  onPhone && kind !== "read" && now - seenAt >= FRESH_AFTER_MILLIS;

/**
 * The whole rule. A thought from after an absence, however short, may not
 * belong in a **Note** that a **Restricted Session** can see. Reading one
 * publishes nothing.
 */
export const returnTo = (
  left: Left,
  when: Situation,
  visibleAtWork: boolean
): Return => {
  if (isFresh(left, when)) {
    return "fresh";
  }
  return visibleAtWork && left.kind !== "read" ? "ask" : "resume";
};

const isAllowing = (address: string) => address.startsWith(ALLOW_PATH);

/** What the app shows first. */
export interface Opening {
  /** The **Note** of the opening editor. */
  readonly captureId: string;
  readonly path: string;
}

/**
 * Decides it from the address and what the last window left. Whether to ask is
 * up to `Whereabouts`, which hears who can see the **Note**.
 */
export const openingOf = (
  place: LastPlace | undefined,
  address: string,
  when: Situation
): Opening => {
  const captureId = crypto.randomUUID();
  const start = AppRoute.Capture.href();
  if (!place) {
    return { captureId, path: address };
  }
  const reading = AppRoute.ReadNote.href({ params: { id: place.id } });
  if (address === reading) {
    return { captureId, path: address };
  }
  if (isFresh(place, when)) {
    // A phone that scanned a QR code came for that, and may never go back to it.
    return { captureId, path: isAllowing(address) ? address : start };
  }
  if (place.kind === "capture") {
    return { captureId: place.id, path: address };
  }
  const editing = AppRoute.EditNote.href({ params: { id: place.id } });
  const there = place.kind === "read" ? reading : editing;
  // A computer opens on every note.
  const asked = address !== start || !when.onPhone;
  return { captureId, path: asked ? address : there };
};
